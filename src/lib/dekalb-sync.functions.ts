import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const refreshCountyData = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { syncDeKalbCountyDataForUser } = await import("@/lib/dekalb-importers.server");
    const { recheckWatchlistForUser } = await import("@/lib/autopilot-engine.server");
    const syncResult = await syncDeKalbCountyDataForUser(
      context.supabase,
      context.userId,
      "manual",
    );
    const watchlistResult = await recheckWatchlistForUser(context.supabase, context.userId);
    return { ...syncResult, watchlistResult };
  });

export const getLatestCountySync = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("county_sync_runs")
      .select("*")
      .eq("user_id", context.userId)
      .order("started_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data;
  });
