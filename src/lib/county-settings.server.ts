import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export async function loadCountySettingsState(
  supabase: SupabaseClient<Database>,
  userId: string,
) {
  const [registry, settings, audit] = await Promise.all([
    supabase.from("county_registry").select("*").order("county_key", { ascending: true }),
    supabase
      .from("owner_county_settings")
      .select("*")
      .eq("user_id", userId)
      .order("county_key", { ascending: true }),
    supabase
      .from("county_settings_audit")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(20),
  ]);

  if (registry.error || settings.error || audit.error) {
    throw new Error("Could not load county settings.");
  }

  return {
    registry: registry.data ?? [],
    settings: settings.data ?? [],
    audit: audit.data ?? [],
  };
}

export async function getEnabledCountyKeysForUser(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<string[]> {
  const { data, error } = await supabase
    .from("owner_county_settings")
    .select("county_key")
    .eq("user_id", userId)
    .eq("enabled", true);

  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => row.county_key);
}