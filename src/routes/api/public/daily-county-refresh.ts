import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

export const Route = createFileRoute("/api/public/daily-county-refresh")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authError = await authenticateCronRequest(request);
        if (authError) return authError;

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { syncDeKalbCountyDataForUser } = await import("@/lib/dekalb-importers.server");
        const { getEnabledCountyKeysForUser } = await import("@/lib/county-settings.server");
        const { resolveCountyKey } = await import("@/lib/county-rules");

        // Collect distinct owner user_ids that have properties or chat sessions (bounded)
        const [{ data: propUsers }, { data: chatUsers }] = await Promise.all([
          supabaseAdmin.from("properties").select("user_id").limit(50),
          supabaseAdmin.from("chat_sessions").select("user_id").limit(50),
        ]);

        const userIds = Array.from(
          new Set([
            ...(propUsers ?? []).map((r) => r.user_id),
            ...(chatUsers ?? []).map((r) => r.user_id),
          ]),
        ).slice(0, 10);

        const results = [];
        for (const userId of userIds) {
          const enabledKeys = await getEnabledCountyKeysForUser(supabaseAdmin, userId);
          for (const key of enabledKeys) {
            if (resolveCountyKey(key) !== "dekalb_ga") continue;
            const result = await syncDeKalbCountyDataForUser(supabaseAdmin, userId, "scheduled");
            results.push({
              userId,
              countyKey: key,
              status: result.status,
              imported: result.importedCount,
              updated: result.updatedCount,
            });
          }
        }

        return new Response(JSON.stringify({ ok: true, usersSynced: results.length, results }), {
          status: 200,
          headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
        });
      },
    },
  },
});
