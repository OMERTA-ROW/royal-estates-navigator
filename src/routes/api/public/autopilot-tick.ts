import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

export const Route = createFileRoute("/api/public/autopilot-tick")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authError = await authenticateCronRequest(request);
        if (authError) return authError;

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { runScheduledAutopilotTickForUser } = await import("@/lib/autopilot-engine.server");

        const [{ data: propUsers }, { data: schedUsers }] = await Promise.all([
          supabaseAdmin.from("properties").select("user_id").limit(50),
          supabaseAdmin.from("county_autopilot_schedules").select("user_id").limit(50),
        ]);

        const userIds = Array.from(
          new Set([
            ...(propUsers ?? []).map((r) => r.user_id),
            ...(schedUsers ?? []).map((r) => r.user_id),
          ]),
        ).slice(0, 10);

        const results = [];
        for (const userId of userIds) {
          const res = await runScheduledAutopilotTickForUser(supabaseAdmin, userId);
          results.push({ userId, ...res });
        }

        return new Response(JSON.stringify({ ok: true, usersProcessed: results.length, results }), {
          status: 200,
          headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
        });
      },
    },
  },
});
