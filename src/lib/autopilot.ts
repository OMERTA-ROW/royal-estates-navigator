import type { CountyAcquisitionRules, CountyOpenRecordsOffice } from "@/lib/county-rules";
import {
  computeRedemptionDeadline,
  getDaysUntilDeadline,
  isQualifyingPrimeEstate,
  normalizeParcelId,
} from "@/lib/dekalb";

export const STACY_MAILBOX_EMAIL = "royalestates28th@gmail.com";
export const GMAIL_CONNECT_URL =
  "https://lovable.dev/connectors/google_mail/connect?workspace=qTqTdBvij3LL2HnYLgG8";

export type AutopilotCadence = "quarterly" | "semiannual";

/** Adds N business days (Mon–Fri) to a date. Used for GA Open Records Act 3-business-day deadline. */
export function addBusinessDays(start: Date, businessDays: number): Date {
  const result = new Date(start.getTime());
  let added = 0;
  while (added < businessDays) {
    result.setUTCDate(result.getUTCDate() + 1);
    const day = result.getUTCDay();
    if (day !== 0 && day !== 6) {
      added += 1;
    }
  }
  return result;
}

/** Computes next scheduled records request date (+3 months quarterly, +6 months semiannual). */
export function computeNextRequestDate(from: Date, cadence: AutopilotCadence): Date {
  const next = new Date(from.getTime());
  next.setUTCMonth(next.getUTCMonth() + (cadence === "semiannual" ? 6 : 3));
  return next;
}

export function draftOpenRecordsRequest(
  county: CountyAcquisitionRules,
  office: CountyOpenRecordsOffice,
  requesterEmail: string = STACY_MAILBOX_EMAIL,
): { subject: string; body: string } {
  const subject = `Open Records Request (${county.openRecordsStatute}) — ${county.countyLabel} Residential Tax-Sale / Post-Auction Inventory`;
  const body = [
    `To: ${office.officeName}`,
    "",
    `Pursuant to the ${county.openRecordsStatute}, I respectfully request electronic copies (CSV, Excel, or PDF) of the current records maintained by your office regarding ${office.recordsScope} in ${county.countyLabel}.`,
    "",
    "Specifically, for residential properties only (excluding vacant land where separable), please provide:",
    "1. Parcel ID / Tax Map ID",
    "2. Street address and city",
    "3. Tax sale date or acquisition/struck-off date (if applicable)",
    "4. Redemption status and statutory redemption deadline (if applicable)",
    "5. Amounts owed, tax payoff / FiFa balance, or published minimum/disposition price",
    "",
    `Please send the responsive records electronically to ${requesterEmail}. Under Georgia law, a response is due within ${county.openRecordsResponseBusinessDays} business days. If any fee applies before production, please notify me with an itemized estimate first.`,
    "",
    "Thank you for your assistance,",
    "Royalty Estates",
    requesterEmail,
  ].join("\n");

  return { subject, body };
}

export interface ParsedCountyRecord {
  parcelId: string | null;
  address: string | null;
  city: string | null;
  taxSaleDate: string | null;
  redemptionStatus: string | null;
  redemptionDeadline: string | null;
  backTaxes: number | null;
  askingPrice: number | null;
  scheduledForAuction: boolean;
  isPostAuctionLeftover: boolean;
  rawSnippet: string;
}

function parseOptionalNumber(raw: string | undefined): number | null {
  if (!raw) return null;
  const cleaned = raw.replace(/[$,\s]/g, "");
  if (!cleaned || !/^-?\d+(\.\d+)?$/.test(cleaned)) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function parseOptionalIsoDate(raw: string | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const mdy = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (mdy) {
    const [, m, d, y] = mdy;
    return `${y}-${m!.padStart(2, "0")}-${d!.padStart(2, "0")}`;
  }
  return null;
}

function splitDelimitedLine(line: string, delimiter: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i]!;
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === delimiter && !inQuotes) {
      out.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

/** Parses CSV or TSV attachment text into candidate parcel records without inventing missing values. */
export function parseCountyReplyCsv(text: string): ParsedCountyRecord[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const headerLine = lines[0]!;
  const delimiter = headerLine.includes("\t") ? "\t" : ",";
  const headers = splitDelimitedLine(headerLine, delimiter).map((h) => h.toLowerCase());

  const findCol = (patterns: RegExp[]) => headers.findIndex((h) => patterns.some((p) => p.test(h)));

  const parcelIdx = findCol([/parcel/, /pin/, /tax.?id/, /apn/]);
  const addrIdx = findCol([/address/, /location/, /situs/, /street/]);
  const cityIdx = findCol([/city/]);
  const saleDateIdx = findCol([/sale.?date/, /auction.?date/, /tax.?sale/]);
  const redempDeadlineIdx = findCol([/redemp.*(date|deadline|end|exp)/]);
  const redempStatusIdx = findCol([/redemp.*status/, /status/]);
  const backTaxIdx = findCol([/tax/, /owed/, /fifa/, /payoff/, /delinq/]);
  const priceIdx = findCol([/price/, /min.*bid/, /offer/, /disposition/, /asking/]);

  const results: ParsedCountyRecord[] = [];
  for (let i = 1; i < lines.length; i += 1) {
    const cols = splitDelimitedLine(lines[i]!, delimiter);
    const get = (idx: number) => (idx >= 0 ? cols[idx]?.trim() || undefined : undefined);

    const parcelId = get(parcelIdx) ?? null;
    const address = get(addrIdx) ?? null;
    const city = get(cityIdx) ?? null;
    const taxSaleDate = parseOptionalIsoDate(get(saleDateIdx));
    const rawDeadline = parseOptionalIsoDate(get(redempDeadlineIdx));
    const redemptionDeadline =
      rawDeadline ?? (taxSaleDate ? computeRedemptionDeadline(taxSaleDate) : null);
    const statusText = (get(redempStatusIdx) ?? "").toLowerCase();
    const scheduledForAuction =
      statusText.includes("upcoming") ||
      statusText.includes("scheduled") ||
      statusText.includes("pending auction");
    const isPostAuctionLeftover =
      statusText.includes("struck") ||
      statusText.includes("leftover") ||
      statusText.includes("county") ||
      statusText.includes("land bank") ||
      statusText.includes("surplus") ||
      (!scheduledForAuction && Boolean(taxSaleDate));

    let redemptionStatus: string | null = null;
    if (statusText.includes("barred")) {
      redemptionStatus = "barred";
    } else if (statusText.includes("expired") || statusText.includes("over")) {
      redemptionStatus = "over";
    } else if (statusText.includes("surplus") || statusText.includes("land bank")) {
      redemptionStatus = "not_applicable";
    } else if (redemptionDeadline) {
      const days = getDaysUntilDeadline(redemptionDeadline);
      redemptionStatus =
        days !== null && days <= 0 ? "over" : days !== null && days <= 90 ? "ending_soon" : "open";
    }

    results.push({
      parcelId,
      address,
      city,
      taxSaleDate,
      redemptionStatus,
      redemptionDeadline,
      backTaxes: parseOptionalNumber(get(backTaxIdx)),
      askingPrice: parseOptionalNumber(get(priceIdx)),
      scheduledForAuction,
      isPostAuctionLeftover,
      rawSnippet: lines[i]!.slice(0, 280),
    });
  }
  return results;
}

export type IngestDisposition =
  | { destination: "prime_estate"; reason: string }
  | {
      destination: "watchlist";
      watchReason: "scheduled_auction" | "redemption_12_24m";
      reason: string;
    }
  | { destination: "needs_review"; reason: string };

export function classifyIngestedRecord(
  record: ParsedCountyRecord,
  now: Date = new Date(),
): IngestDisposition {
  if (!record.parcelId || !normalizeParcelId(record.parcelId)) {
    return { destination: "needs_review", reason: "Missing or unreadable parcel ID." };
  }
  if (!record.address) {
    return { destination: "needs_review", reason: "Missing property street address." };
  }

  if (record.scheduledForAuction) {
    return {
      destination: "watchlist",
      watchReason: "scheduled_auction",
      reason: "Delinquent parcel headed to auction — tracked in Coming Up watchlist.",
    };
  }

  const daysLeft = getDaysUntilDeadline(record.redemptionDeadline, now);
  if (daysLeft !== null && daysLeft > 365 && daysLeft <= 730) {
    return {
      destination: "watchlist",
      watchReason: "redemption_12_24m",
      reason: `Redemption ends in ${Math.round(daysLeft / 30)} months (12–24m window) — tracked in Coming Up watchlist.`,
    };
  }

  const primeCheck = isQualifyingPrimeEstate(
    {
      is_post_auction_leftover: record.isPostAuctionLeftover,
      scheduled_for_auction: record.scheduledForAuction,
      redemption_status: record.redemptionStatus ?? "unverified",
      redemption_deadline: record.redemptionDeadline,
    },
    now,
  );

  if (primeCheck.qualifies) {
    return { destination: "prime_estate", reason: "Meets Prime Estates rules." };
  }

  return {
    destination: "needs_review",
    reason: `Uncertain qualification: ${primeCheck.reasons.join(" ")}`,
  };
}

export function shouldPromoteWatchlistItem(
  item: {
    watch_reason: string;
    redemption_deadline: string | null;
  },
  matchedProperty?: {
    is_post_auction_leftover: boolean;
    scheduled_for_auction: boolean;
    redemption_status: string;
    redemption_deadline: string | null;
  } | null,
  now: Date = new Date(),
): { promote: boolean; reason: string } {
  const effectiveDeadline = matchedProperty?.redemption_deadline ?? item.redemption_deadline;
  const daysLeft = getDaysUntilDeadline(effectiveDeadline, now);

  if (
    matchedProperty &&
    matchedProperty.is_post_auction_leftover &&
    !matchedProperty.scheduled_for_auction
  ) {
    const check = isQualifyingPrimeEstate(matchedProperty, now);
    if (check.qualifies) {
      return {
        promote: true,
        reason: "Passed through auction and landed with the county / qualifying inventory.",
      };
    }
  }

  if (item.watch_reason === "redemption_12_24m" && daysLeft !== null && daysLeft <= 365) {
    return {
      promote: true,
      reason:
        daysLeft <= 0
          ? "Redemption window has expired — now ready for Prime Estates."
          : `Redemption window entered the 12-month range (${daysLeft} days remaining).`,
    };
  }

  return { promote: false, reason: "Still in Coming Up watchlist." };
}
