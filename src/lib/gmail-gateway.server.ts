import { GMAIL_CONNECT_URL, STACY_MAILBOX_EMAIL } from "@/lib/autopilot";

const GMAIL_GATEWAY_BASE = "https://connector-gateway.lovable.dev/google_mail/gmail/v1";

function getGatewayHeaders(): { headers: Record<string, string> } | null {
  const lovableKey = process.env["LOVABLE_API_KEY"];
  const gmailKey = process.env["GOOGLE_MAIL_API_KEY"];
  if (!lovableKey || !gmailKey) return null;
  return {
    headers: {
      Authorization: `Bearer ${lovableKey}`,
      "X-Connection-Api-Key": gmailKey,
    },
  };
}

function b64Utf8(s: string): string {
  return btoa(Array.from(new TextEncoder().encode(s), (b) => String.fromCharCode(b)).join(""));
}

function encodeHeader(v: string): string {
  const isAscii = Array.from(v).every((ch) => ch.charCodeAt(0) <= 127);
  return isAscii ? v : `=?UTF-8?B?${b64Utf8(v)}?=`;
}

function toBase64Url(s: string): string {
  return b64Utf8(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function decodeBase64Url(data: string): string {
  const padded = data.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return new TextDecoder("utf-8", { fatal: false }).decode(bytes);
}

export interface GmailStatusResult {
  connected: boolean;
  expectedMailbox: string;
  connectedMailbox: string | null;
  connectUrl: string;
  error: string | null;
}

export async function getGmailConnectorStatus(): Promise<GmailStatusResult> {
  const auth = getGatewayHeaders();
  if (!auth) {
    return {
      connected: false,
      expectedMailbox: STACY_MAILBOX_EMAIL,
      connectedMailbox: null,
      connectUrl: GMAIL_CONNECT_URL,
      error: "Gmail connector is not linked yet.",
    };
  }

  try {
    const res = await fetch(`${GMAIL_GATEWAY_BASE}/users/me/profile`, {
      headers: auth.headers,
    });
    if (!res.ok) {
      const errText = await res.text();
      return {
        connected: false,
        expectedMailbox: STACY_MAILBOX_EMAIL,
        connectedMailbox: null,
        connectUrl: GMAIL_CONNECT_URL,
        error: `Gmail connection check failed [${res.status}]: ${errText.slice(0, 160)}`,
      };
    }
    const profile = (await res.json()) as { emailAddress?: string };
    return {
      connected: true,
      expectedMailbox: STACY_MAILBOX_EMAIL,
      connectedMailbox: profile.emailAddress ?? null,
      connectUrl: GMAIL_CONNECT_URL,
      error: null,
    };
  } catch (err) {
    return {
      connected: false,
      expectedMailbox: STACY_MAILBOX_EMAIL,
      connectedMailbox: null,
      connectUrl: GMAIL_CONNECT_URL,
      error: err instanceof Error ? err.message : "Failed to reach Gmail connector.",
    };
  }
}

export async function sendGmailMessage(input: {
  to: string;
  subject: string;
  body: string;
}): Promise<{ id: string; threadId: string }> {
  const auth = getGatewayHeaders();
  if (!auth) {
    throw new Error(
      `Gmail is not connected yet. Connect ${STACY_MAILBOX_EMAIL} first before approving and sending.`,
    );
  }

  const rawEmail = [
    `To: ${input.to}`,
    `Subject: ${encodeHeader(input.subject)}`,
    "MIME-Version: 1.0",
    'Content-Type: text/plain; charset="UTF-8"',
    "",
    input.body,
  ].join("\r\n");

  const res = await fetch(`${GMAIL_GATEWAY_BASE}/users/me/messages/send`, {
    method: "POST",
    headers: { ...auth.headers, "Content-Type": "application/json" },
    body: JSON.stringify({ raw: toBase64Url(rawEmail) }),
  });

  if (!res.ok) {
    const errBody = await res.text();
    throw new Error(`Gmail send failed [${res.status}]: ${errBody.slice(0, 220)}`);
  }

  const data = (await res.json()) as { id: string; threadId: string };
  return { id: data.id, threadId: data.threadId };
}

export interface GmailAttachmentContent {
  filename: string;
  mimeType: string;
  textContent: string | null;
}

export interface GmailReplyMessage {
  id: string;
  threadId: string;
  from: string;
  subject: string;
  date: string;
  bodyText: string;
  attachments: GmailAttachmentContent[];
}

interface GmailPayloadPart {
  filename?: string;
  mimeType?: string;
  body?: { data?: string; attachmentId?: string };
  parts?: GmailPayloadPart[];
}

function collectParts(part: GmailPayloadPart | undefined, acc: GmailPayloadPart[]) {
  if (!part) return;
  acc.push(part);
  if (part.parts) {
    for (const child of part.parts) collectParts(child, acc);
  }
}

export async function fetchRecentCountyReplies(
  query: string = "newer_than:30d -from:me",
  maxResults: number = 15,
): Promise<GmailReplyMessage[]> {
  const auth = getGatewayHeaders();
  if (!auth) return [];

  const listUrl = `${GMAIL_GATEWAY_BASE}/users/me/messages?maxResults=${maxResults}&q=${encodeURIComponent(query)}`;
  const listRes = await fetch(listUrl, { headers: auth.headers });
  if (!listRes.ok) {
    const errBody = await listRes.text();
    throw new Error(`Gmail list failed [${listRes.status}]: ${errBody.slice(0, 220)}`);
  }
  const listJson = (await listRes.json()) as { messages?: Array<{ id: string; threadId: string }> };
  const messages = listJson.messages ?? [];
  const replies: GmailReplyMessage[] = [];

  for (const m of messages) {
    const msgRes = await fetch(`${GMAIL_GATEWAY_BASE}/users/me/messages/${m.id}?format=full`, {
      headers: auth.headers,
    });
    if (!msgRes.ok) continue;
    const msg = (await msgRes.json()) as {
      id: string;
      threadId: string;
      payload?: GmailPayloadPart & { headers?: Array<{ name: string; value: string }> };
    };
    const headers = msg.payload?.headers ?? [];
    const h = (name: string) =>
      headers.find((x) => x.name.toLowerCase() === name.toLowerCase())?.value ?? "";

    const allParts: GmailPayloadPart[] = [];
    collectParts(msg.payload, allParts);

    const textParts = allParts
      .filter((p) => p.mimeType === "text/plain" && p.body?.data)
      .map((p) => decodeBase64Url(p.body!.data!));

    const attachments: GmailAttachmentContent[] = [];
    for (const p of allParts) {
      if (!p.filename) continue;
      const mime = p.mimeType ?? "application/octet-stream";
      const isTextLike =
        /\.(csv|tsv|txt)$/i.test(p.filename) || mime.includes("csv") || mime.includes("text/plain");
      let textContent: string | null = null;

      if (isTextLike && p.body?.attachmentId) {
        const attRes = await fetch(
          `${GMAIL_GATEWAY_BASE}/users/me/messages/${m.id}/attachments/${p.body.attachmentId}`,
          { headers: auth.headers },
        );
        if (attRes.ok) {
          const attJson = (await attRes.json()) as { data?: string };
          if (attJson.data) textContent = decodeBase64Url(attJson.data);
        }
      } else if (isTextLike && p.body?.data) {
        textContent = decodeBase64Url(p.body.data);
      }

      attachments.push({ filename: p.filename, mimeType: mime, textContent });
    }

    replies.push({
      id: msg.id,
      threadId: msg.threadId,
      from: h("From"),
      subject: h("Subject"),
      date: h("Date"),
      bodyText: textParts.join("\n").trim(),
      attachments,
    });
  }

  return replies;
}
