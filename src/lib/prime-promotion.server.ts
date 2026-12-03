import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export async function loadPromotionState(supabase: SupabaseClient<Database>, userId: string) {
  const [criteria, evidence] = await Promise.all([
    supabase.from("prime_owner_criteria").select("*").eq("user_id", userId).maybeSingle(),
    supabase
      .from("prime_county_evidence")
      .select("*")
      .eq("user_id", userId)
      .order("recorded_at", { ascending: false }),
  ]);
  if (criteria.error || evidence.error)
    throw new Error("Could not load private promotion criteria and evidence.");
  return { criteria: criteria.data, evidence: evidence.data ?? [] };
}
