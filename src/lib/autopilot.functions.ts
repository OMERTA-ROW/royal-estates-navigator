import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { computeNextRequestDate, type AutopilotCadence } from "@/lib/autopilot";

export const getAutopilotDashboard = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { ensureDefaultSchedulesForUser } = await import("@/lib/autopilot-engine.server");
    const { getGmailConnectorStatus } = await import("@/lib/gmail-gateway.server");

    await ensureDefaultSchedulesForUser(context.supabase, context.userId);

    const [gmailStatus, requestsRes, reviewRes, watchlistRes, schedulesRes, activityRes] =
      await Promise.all([
        getGmailConnectorStatus(),
        context.supabase
          .from("records_requests")
          .select("*")
          .eq("user_id", context.userId)
          .order("created_at", { ascending: false })
          .limit(50),
        context.supabase
          .from("autopilot_review_queue")
          .select("*")
          .eq("user_id", context.userId)
          .eq("status", "pending")
          .order("created_at", { ascending: false })
          .limit(50),
        context.supabase
          .from("property_watchlist")
          .select("*")
          .eq("user_id", context.userId)
          .order("updated_at", { ascending: false })
          .limit(100),
        context.supabase
          .from("county_autopilot_schedules")
          .select("*")
          .eq("user_id", context.userId)
          .order("county_label", { ascending: true }),
        context.supabase
          .from("autopilot_activity_log")
          .select("*")
          .eq("user_id", context.userId)
          .order("created_at", { ascending: false })
          .limit(50),
      ]);

    return {
      gmailStatus,
      requests: requestsRes.data ?? [],
      reviewQueue: reviewRes.data ?? [],
      watchlist: watchlistRes.data ?? [],
      schedules: schedulesRes.data ?? [],
      activityLog: activityRes.data ?? [],
    };
  });

export const draftCountyRecordsRequests = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { countyKey?: string }) => input)
  .handler(async ({ data, context }) => {
    const { draftCountyRequestsForUser } = await import("@/lib/autopilot-engine.server");
    return draftCountyRequestsForUser(
      context.supabase,
      context.userId,
      data.countyKey ?? "dekalb_ga",
    );
  });

export const approveAndSendRecordsRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { requestId: string }) => input)
  .handler(async ({ data, context }) => {
    const { approveAndSendRequestForUser } = await import("@/lib/autopilot-engine.server");
    return approveAndSendRequestForUser(context.supabase, context.userId, data.requestId);
  });

export const cancelRecordsRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { requestId: string }) => input)
  .handler(async ({ data, context }) => {
    const { logAutopilotActivity } = await import("@/lib/autopilot-engine.server");
    const { error } = await context.supabase
      .from("records_requests")
      .update({ status: "cancelled", updated_at: new Date().toISOString() })
      .eq("id", data.requestId)
      .eq("user_id", context.userId)
      .eq("status", "pending_approval");
    if (error) throw new Error(error.message);
    await logAutopilotActivity(
      context.supabase,
      context.userId,
      "dekalb_ga",
      "request_cancelled",
      "Cancelled drafted Open Records request from Outbox.",
      { requestId: data.requestId },
    );
    return { ok: true };
  });

export const checkInboxNow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { ingestGmailRepliesForUser } = await import("@/lib/autopilot-engine.server");
    return ingestGmailRepliesForUser(context.supabase, context.userId);
  });

export const recheckWatchlistNow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { recheckWatchlistForUser } = await import("@/lib/autopilot-engine.server");
    return recheckWatchlistForUser(context.supabase, context.userId);
  });

export const updateCountySchedule = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: { countyKey: string; cadence: AutopilotCadence; enabled: boolean }) => input,
  )
  .handler(async ({ data, context }) => {
    const { logAutopilotActivity } = await import("@/lib/autopilot-engine.server");
    const nextDue = computeNextRequestDate(new Date(), data.cadence).toISOString();
    const { error } = await context.supabase
      .from("county_autopilot_schedules")
      .update({
        cadence: data.cadence,
        enabled: data.enabled,
        next_request_due_at: nextDue,
        updated_at: new Date().toISOString(),
      })
      .eq("user_id", context.userId)
      .eq("county_key", data.countyKey);
    if (error) throw new Error(error.message);

    await logAutopilotActivity(
      context.supabase,
      context.userId,
      data.countyKey,
      "schedule_updated",
      `Updated ${data.countyKey} records request schedule to ${data.cadence === "semiannual" ? "every 6 months" : "quarterly"} (${data.enabled ? "enabled" : "paused"}).`,
      { cadence: data.cadence, enabled: data.enabled, nextRequestDueAt: nextDue },
    );
    return { ok: true, nextRequestDueAt: nextDue };
  });

export const resolveReviewItem = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string; status: "resolved" | "dismissed" }) => input)
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("autopilot_review_queue")
      .update({ status: data.status })
      .eq("id", data.id)
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
