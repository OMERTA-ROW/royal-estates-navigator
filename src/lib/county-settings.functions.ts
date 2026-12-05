import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { resolveCountyKey } from "@/lib/county-rules";

export const getCountySettingsState = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { loadCountySettingsState } = await import("@/lib/county-settings.server");
    return loadCountySettingsState(context.supabase, context.userId);
  });

export const updateCountySetting = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      county_key: z.string().trim().min(1).max(64),
      enabled: z.boolean(),
    }),
  )
  .handler(async ({ context, data }) => {
    const resolved = resolveCountyKey(data.county_key);
    if (!resolved) {
      throw new Error(`Unsupported or unknown county: "${data.county_key}".`);
    }

    const { error } = await context.supabase.from("owner_county_settings").upsert(
      {
        user_id: context.userId,
        county_key: resolved,
        enabled: data.enabled,
        discovery_enabled: false,
      },
      { onConflict: "user_id,county_key" },
    );

    if (error) {
      throw new Error(error.message);
    }

    return { ok: true, county_key: resolved, enabled: data.enabled };
  });