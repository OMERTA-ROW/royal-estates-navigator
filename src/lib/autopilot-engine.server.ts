import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/integrations/supabase/types";
import { getCountyRules, listConfiguredCounties } from "@/lib/county-rules";
import {
  addBusinessDays,
  classifyIngestedRecord,
  computeNextRequestDate,
  draftOpenRecordsRequest,
  parseCountyReplyCsv,
  type AutopilotCadence,
} from "@/lib/autopilot";
import {
  fetchRecentCountyReplies,
  getGmailConnectorStatus,
  sendGmailMessage,
} from "@/lib/gmail-gateway.server";
import { getDaysUntilDeadline, normalizeParcelId } from "@/lib/dekalb";
import { evaluatePromotion } from "@/lib/prime-promotion";
import { loadPromotionState } from "@/lib/prime-promotion.server";

type DbClient = SupabaseClient<Database>;

export async function logAutopilotActivity(
  supabase: DbClient,
  userId: string,
  countyKey: string,
  eventType: string,
  summary: string,
  details: Record<string, Json | undefined> = {},
) {
  await supabase.from("autopilot_activity_log").insert({
    user_id: userId,
    county_key: countyKey,
    event_type: eventType,
    summary,
    details: details as NonNullable<Json>,
  });
}

export async function ensureDefaultSchedulesForUser(supabase: DbClient, userId: string) {
  const counties = listConfiguredCounties();
  for (const c of counties) {
    const nextDue = computeNextRequestDate(new Date(), "quarterly").toISOString();
    await supabase.from("county_autopilot_schedules").upsert(
      {
        user_id: userId,
        county_key: c.countyKey,
        county_label: c.countyLabel,
        cadence: "quarterly",
        enabled: true,
        next_request_due_at: nextDue,
      },
      { onConflict: "user_id,county_key", ignoreDuplicates: true },
    );
  }
}

export async function draftCountyRequestsForUser(
  supabase: DbClient,
  userId: string,
  countyKey: string = "dekalb_ga",
): Promise<{ draftedCount: number; skippedCount: number }> {
  const county = getCountyRules(countyKey);
  const { data: existing } = await supabase
    .from("records_requests")
    .select("office_key, status")
    .eq("user_id", userId)
    .eq("county_key", county.countyKey)
    .eq("status", "pending_approval");

  const pendingOffices = new Set((existing ?? []).map((r) => r.office_key));
  let draftedCount = 0;
  let skippedCount = 0;

  for (const office of county.openRecordsOffices) {
    if (pendingOffices.has(office.officeKey)) {
      skippedCount += 1;
      continue;
    }
    const { subject, body } = draftOpenRecordsRequest(county, office);
    const { error } = await supabase.from("records_requests").insert({
      user_id: userId,
      county_key: county.countyKey,
      office_key: office.officeKey,
      office_name: office.officeName,
      recipient_email: office.recipientEmail,
      subject,
      body,
      status: "pending_approval",
    });
    if (!error) {
      draftedCount += 1;
    }
  }

  if (draftedCount > 0) {
    await logAutopilotActivity(
      supabase,
      userId,
      county.countyKey,
      "requests_drafted",
      `Drafted ${draftedCount} Georgia Open Records request(s) into Outbox — needs approval.`,
      { draftedCount, skippedCount },
    );
  }

  return { draftedCount, skippedCount };
}

export async function approveAndSendRequestForUser(
  supabase: DbClient,
  userId: string,
  requestId: string,
) {
  const { data: req, error } = await supabase
    .from("records_requests")
    .select("*")
    .eq("id", requestId)
    .eq("user_id", userId)
    .maybeSingle();

  if (error || !req) throw new Error("Records request not found.");
  if (req.status !== "pending_approval") {
    throw new Error("Only pending requests in the Outbox can be approved and sent.");
  }

  const sent = await sendGmailMessage({
    to: req.recipient_email,
    subject: req.subject,
    body: req.body,
  });

  const now = new Date();
  const county = getCountyRules(req.county_key);
  const replyDue = addBusinessDays(now, county.openRecordsResponseBusinessDays);

  const { error: updErr } = await supabase
    .from("records_requests")
    .update({
      status: "sent",
      sent_at: now.toISOString(),
      reply_due_at: replyDue.toISOString(),
      gmail_message_id: sent.id,
      gmail_thread_id: sent.threadId,
      last_error: null,
      updated_at: now.toISOString(),
    })
    .eq("id", req.id)
    .eq("user_id", userId);

  if (updErr) throw new Error(updErr.message);

  const { data: sched } = await supabase
    .from("county_autopilot_schedules")
    .select("cadence")
    .eq("user_id", userId)
    .eq("county_key", req.county_key)
    .maybeSingle();

  const cadence: AutopilotCadence = sched?.cadence === "semiannual" ? "semiannual" : "quarterly";
  await supabase
    .from("county_autopilot_schedules")
    .update({
      last_requested_at: now.toISOString(),
      next_request_due_at: computeNextRequestDate(now, cadence).toISOString(),
      updated_at: now.toISOString(),
    })
    .eq("user_id", userId)
    .eq("county_key", req.county_key);

  await logAutopilotActivity(
    supabase,
    userId,
    req.county_key,
    "request_sent",
    `Approved and sent Open Records request to ${req.office_name} (${req.recipient_email}). Reply due ${replyDue.toISOString().slice(0, 10)}.`,
    { requestId: req.id, gmailMessageId: sent.id, replyDueAt: replyDue.toISOString() },
  );

  return { id: req.id, gmailMessageId: sent.id, replyDueAt: replyDue.toISOString() };
}

export async function ingestGmailRepliesForUser(supabase: DbClient, userId: string) {
  const status = await getGmailConnectorStatus();
  if (!status.connected) {
    return {
      connected: false,
      messagesChecked: 0,
      primeAddedOrUpdated: 0,
      watchlistAdded: 0,
      queuedForReview: 0,
      message: status.error ?? "Gmail connector not connected.",
    };
  }

  const { data: sentRequests } = await supabase
    .from("records_requests")
    .select("*")
    .eq("user_id", userId)
    .in("status", ["sent", "overdue"]);

  const threadToRequest = new Map(
    (sentRequests ?? [])
      .filter((r) => Boolean(r.gmail_thread_id))
      .map((r) => [r.gmail_thread_id!, r]),
  );

  const replies = await fetchRecentCountyReplies(
    'newer_than:30d -from:me (dekalbcountyga.gov OR dekalbtax.org OR drlb.org OR dekalbsheriff.org OR "Open Records")',
    15,
  );

  let primeAddedOrUpdated = 0;
  let watchlistAdded = 0;
  let queuedForReview = 0;
  const nowIso = new Date().toISOString();

  for (const msg of replies) {
    const matchedReq = threadToRequest.get(msg.threadId) ?? null;
    const countyKey = matchedReq?.county_key ?? "dekalb_ga";
    const county = getCountyRules(countyKey);

    if (matchedReq && matchedReq.status !== "replied") {
      await supabase
        .from("records_requests")
        .update({ status: "replied", replied_at: nowIso, updated_at: nowIso })
        .eq("id", matchedReq.id)
        .eq("user_id", userId);
    }

    if (msg.attachments.length === 0) {
      await supabase.from("autopilot_review_queue").insert({
        user_id: userId,
        county_key: countyKey,
        request_id: matchedReq?.id ?? null,
        gmail_message_id: msg.id,
        sender_email: msg.from,
        subject: msg.subject,
        reason: "County reply has no structured CSV/spreadsheet attachment — review email body.",
        raw_snippet: msg.bodyText.slice(0, 400),
      });
      queuedForReview += 1;
      continue;
    }

    for (const att of msg.attachments) {
      if (!att.textContent) {
        await supabase.from("autopilot_review_queue").insert({
          user_id: userId,
          county_key: countyKey,
          request_id: matchedReq?.id ?? null,
          gmail_message_id: msg.id,
          sender_email: msg.from,
          subject: msg.subject,
          attachment_name: att.filename,
          reason: `Attachment "${att.filename}" (${att.mimeType}) requires manual review or CSV export — no values invented.`,
          raw_snippet: msg.bodyText.slice(0, 300),
        });
        queuedForReview += 1;
        continue;
      }

      const rows = parseCountyReplyCsv(att.textContent);
      if (rows.length === 0) {
        await supabase.from("autopilot_review_queue").insert({
          user_id: userId,
          county_key: countyKey,
          request_id: matchedReq?.id ?? null,
          gmail_message_id: msg.id,
          sender_email: msg.from,
          subject: msg.subject,
          attachment_name: att.filename,
          reason: `Could not extract structured parcel rows from "${att.filename}".`,
          raw_snippet: att.textContent.slice(0, 300),
        });
        queuedForReview += 1;
        continue;
      }

      for (const row of rows) {
        const disposition = classifyIngestedRecord(row);
        const normId = row.parcelId ? normalizeParcelId(row.parcelId) : "";
        const sourceLabel = `County Reply Email: ${msg.subject || att.filename} (${att.filename})`;

        if (disposition.destination === "prime_estate" && row.parcelId && row.address) {
          const { data: existingProp } = await supabase
            .from("properties")
            .select("id, price_status, asking_price")
            .eq("user_id", userId)
            .eq("normalized_parcel_id", normId)
            .maybeSingle();

          const preserveOwnerPrice = existingProp?.price_status === "owner_entered";
          const priceStatus = preserveOwnerPrice
            ? "owner_entered"
            : row.askingPrice !== null
              ? "verified"
              : row.backTaxes !== null
                ? "estimated"
                : "unverified";

          const payload = {
            user_id: userId,
            parcel_id: row.parcelId,
            normalized_parcel_id: normId,
            address: row.address,
            city: row.city ?? "Decatur",
            county: county.countyLabel.replace(/, GA$/i, ""),
            state: county.state,
            tax_sale_date: row.taxSaleDate,
            redemption_status: row.redemptionStatus ?? "unverified",
            redemption_deadline: row.redemptionDeadline,
            back_taxes: row.backTaxes,
            asking_price: preserveOwnerPrice ? existingProp.asking_price : row.askingPrice,
            price_status: priceStatus,
            price_source: !preserveOwnerPrice && row.askingPrice !== null ? sourceLabel : null,
            price_retrieved_at: !preserveOwnerPrice && row.askingPrice !== null ? nowIso : null,
            is_post_auction_leftover: row.isPostAuctionLeftover,
            scheduled_for_auction: row.scheduledForAuction,
            source_name: sourceLabel,
            retrieved_at: nowIso,
            updated_at: nowIso,
          };

          if (existingProp) {
            await supabase.from("properties").update(payload).eq("id", existingProp.id);
          } else {
            await supabase.from("properties").insert(payload);
          }
          primeAddedOrUpdated += 1;
        } else if (disposition.destination === "watchlist" && row.parcelId && row.address) {
          await supabase.from("property_watchlist").upsert(
            {
              user_id: userId,
              county_key: countyKey,
              parcel_id: row.parcelId,
              normalized_parcel_id: normId,
              address: row.address,
              city: row.city ?? "Decatur",
              state: county.state,
              watch_reason: disposition.watchReason,
              status: "watching",
              tax_sale_date: row.taxSaleDate,
              redemption_deadline: row.redemptionDeadline,
              back_taxes: row.backTaxes,
              asking_price: row.askingPrice,
              source_name: sourceLabel,
              last_checked_at: nowIso,
              updated_at: nowIso,
            },
            { onConflict: "user_id,county_key,normalized_parcel_id" },
          );
          watchlistAdded += 1;
        } else {
          await supabase.from("autopilot_review_queue").insert({
            user_id: userId,
            county_key: countyKey,
            request_id: matchedReq?.id ?? null,
            gmail_message_id: msg.id,
            sender_email: msg.from,
            subject: msg.subject,
            attachment_name: att.filename,
            reason: disposition.reason,
            extracted_parcel_id: row.parcelId,
            extracted_address: row.address,
            raw_snippet: row.rawSnippet,
          });
          queuedForReview += 1;
        }
      }
    }
  }

  if (replies.length > 0) {
    await logAutopilotActivity(
      supabase,
      userId,
      "dekalb_ga",
      "inbox_checked",
      `Checked ${replies.length} county email(s): ${primeAddedOrUpdated} Prime Estates updated, ${watchlistAdded} added to Coming Up watchlist, ${queuedForReview} sent to Needs Review.`,
      { messagesChecked: replies.length, primeAddedOrUpdated, watchlistAdded, queuedForReview },
    );
  }

  return {
    connected: true,
    messagesChecked: replies.length,
    primeAddedOrUpdated,
    watchlistAdded,
    queuedForReview,
    message: null,
  };
}

export async function recheckWatchlistForUser(supabase: DbClient, userId: string) {
  const now = new Date();
  const nowIso = now.toISOString();

  // 1. Seed watchlist with any existing non-qualifying properties headed to auction or in 12-24m redemption
  const { data: allProps } = await supabase.from("properties").select("*").eq("user_id", userId);

  let seededCount = 0;
  for (const p of allProps ?? []) {
    const daysLeft = getDaysUntilDeadline(p.redemption_deadline, now);
    const watchReason = p.scheduled_for_auction
      ? "scheduled_auction"
      : daysLeft !== null && daysLeft > 365 && daysLeft <= 730
        ? "redemption_12_24m"
        : null;

    if (!watchReason) continue;
    const { error } = await supabase.from("property_watchlist").upsert(
      {
        user_id: userId,
        county_key: "dekalb_ga",
        parcel_id: p.parcel_id,
        normalized_parcel_id: p.normalized_parcel_id,
        address: p.address,
        city: p.city,
        state: p.state,
        watch_reason: watchReason,
        status: "watching",
        tax_sale_date: p.tax_sale_date,
        redemption_deadline: p.redemption_deadline,
        back_taxes: p.back_taxes,
        asking_price: p.asking_price,
        source_name: p.source_name,
        source_url: p.source_url,
        last_checked_at: nowIso,
      },
      { onConflict: "user_id,county_key,normalized_parcel_id", ignoreDuplicates: true },
    );
    if (!error) seededCount += 1;
  }

  // 2. Evaluate all active watching items for promotion into Prime Estates
  const { data: watching } = await supabase
    .from("property_watchlist")
    .select("*")
    .eq("user_id", userId)
    .eq("status", "watching");

  const propByNorm = new Map((allProps ?? []).map((p) => [p.normalized_parcel_id, p]));
  const promotion = await loadPromotionState(supabase, userId);
  let promotedCount = 0;

  for (const item of watching ?? []) {
    const matched = propByNorm.get(item.normalized_parcel_id) ?? null;
    const decision = matched
      ? evaluatePromotion(matched, promotion.criteria, promotion.evidence, now)
      : null;

    if (!decision?.qualifies) {
      await supabase
        .from("property_watchlist")
        .update({ last_checked_at: nowIso, updated_at: nowIso })
        .eq("id", item.id);
      continue;
    }

    let propertyId = matched?.id ?? null;
    if (!propertyId) {
      const { data: inserted } = await supabase
        .from("properties")
        .insert({
          user_id: userId,
          parcel_id: item.parcel_id,
          normalized_parcel_id: item.normalized_parcel_id,
          address: item.address,
          city: item.city,
          county: "DeKalb",
          state: item.state,
          tax_sale_date: item.tax_sale_date,
          redemption_deadline: item.redemption_deadline,
          redemption_status: "open",
          is_post_auction_leftover: true,
          scheduled_for_auction: false,
          back_taxes: item.back_taxes,
          asking_price: item.asking_price,
          source_name: item.source_name ?? "Promoted from Coming Up Watchlist",
          source_url: item.source_url,
          retrieved_at: nowIso,
        })
        .select("id")
        .single();
      propertyId = inserted?.id ?? null;
    }

    await supabase
      .from("property_watchlist")
      .update({
        status: "promoted",
        promoted_property_id: propertyId,
        promoted_at: nowIso,
        last_checked_at: nowIso,
        notes: "Current county evidence and saved owner criteria confirmed.",
        updated_at: nowIso,
      })
      .eq("id", item.id);

    await logAutopilotActivity(
      supabase,
      userId,
      item.county_key,
      "watchlist_promoted",
      `Promoted ${item.address} (${item.parcel_id}) from Coming Up Watchlist into Prime Estates: current county evidence and saved owner criteria confirmed.`,
      { watchlistId: item.id, propertyId },
    );
    promotedCount += 1;
  }

  return { checkedCount: (watching ?? []).length, seededCount, promotedCount };
}

export async function runScheduledAutopilotTickForUser(supabase: DbClient, userId: string) {
  const now = new Date();
  await ensureDefaultSchedulesForUser(supabase, userId);

  // Mark overdue sent requests (past 3-business-day GA deadline)
  await supabase
    .from("records_requests")
    .update({ status: "overdue", updated_at: now.toISOString() })
    .eq("user_id", userId)
    .eq("status", "sent")
    .lt("reply_due_at", now.toISOString());

  // Draft new requests into Outbox (never auto-send) if county schedule is due
  const { data: schedules } = await supabase
    .from("county_autopilot_schedules")
    .select("*")
    .eq("user_id", userId)
    .eq("enabled", true);

  let draftedTotal = 0;
  for (const s of schedules ?? []) {
    if (s.next_request_due_at && new Date(s.next_request_due_at) <= now) {
      const { draftedCount } = await draftCountyRequestsForUser(supabase, userId, s.county_key);
      draftedTotal += draftedCount;
    }
  }

  const inboxResult = await ingestGmailRepliesForUser(supabase, userId);
  const watchlistResult = await recheckWatchlistForUser(supabase, userId);

  return { draftedTotal, inboxResult, watchlistResult };
}
