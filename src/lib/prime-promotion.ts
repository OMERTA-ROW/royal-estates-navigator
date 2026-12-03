import type { Database } from "@/integrations/supabase/types";
import { isQualifyingPrimeEstate, normalizeParcelId } from "@/lib/dekalb";

export type PrimeCriteria = Database["public"]["Tables"]["prime_owner_criteria"]["Row"];
export type CountyEvidence = Database["public"]["Tables"]["prime_county_evidence"]["Row"];
export const INITIAL_ELIGIBLE_COUNTIES = ["DeKalb County Georgia"];
export type PromotionParcel = Pick<
  Database["public"]["Tables"]["properties"]["Row"],
  | "id"
  | "user_id"
  | "county"
  | "city"
  | "property_type"
  | "acquisition_mode"
  | "parcel_id"
  | "asking_price"
  | "closing_costs"
  | "back_taxes"
  | "additional_tax_liens"
  | "is_post_auction_leftover"
  | "scheduled_for_auction"
  | "redemption_status"
  | "redemption_deadline"
>;

export function normalizeArea(value: string) {
  return value
    .toLowerCase()
    .replace(/county|georgia|\bga\b/g, "")
    .replace(/[^a-z0-9]/g, "");
}

export function evaluatePromotion(
  parcel: PromotionParcel,
  criteria: PrimeCriteria | null,
  observations: CountyEvidence[],
  now = new Date(),
) {
  const reasons = [...isQualifyingPrimeEstate(parcel, now).reasons];
  if (
    !/residential|single.family|house/i.test(parcel.property_type) ||
    /vacant|land|zoned|commercial|unverified/i.test(parcel.property_type)
  ) {
    reasons.push("Residential house not confirmed.");
  }
  if (
    !/fixed.price|direct purchase|direct application/i.test(parcel.acquisition_mode) ||
    /auction|bidding/i.test(parcel.acquisition_mode.replace(/non-auction/gi, ""))
  ) {
    reasons.push("Fixed-price direct purchase not confirmed.");
  }
  const evidence = observations
    .filter((e) => e.user_id === parcel.user_id && e.property_id === parcel.id)
    .sort(
      (a, b) => Date.parse(b.recorded_at) - Date.parse(a.recorded_at) || b.id.localeCompare(a.id),
    )[0];
  let recheckAt: string | null = null;
  if (!criteria?.configured || criteria.user_id !== parcel.user_id)
    reasons.push("Save owner criteria first.");
  else if (
    !criteria.eligible_areas.some(
      (county) => normalizeArea(parcel.county) === normalizeArea(county),
    )
  ) {
    reasons.push("Outside saved eligible counties.");
  }
  if (
    !evidence ||
    normalizeParcelId(evidence.parcel_id) !== normalizeParcelId(parcel.parcel_id) ||
    normalizeArea(evidence.county) !== normalizeArea(parcel.county)
  ) {
    reasons.push("No matching dated county evidence.");
  } else {
    if (evidence.direct_purchase_status !== "available")
      reasons.push(`County availability: ${evidence.direct_purchase_status}.`);
    const verified = Date.parse(evidence.verified_at);
    const expiration = evidence.expires_at ? Date.parse(evidence.expires_at) : Infinity;
    const due = Math.min(verified + (criteria?.recheck_days ?? 30) * 86_400_000, expiration);
    if (Number.isFinite(due)) recheckAt = new Date(due).toISOString();
    if (
      !Number.isFinite(verified) ||
      !Number.isFinite(due) ||
      verified > now.getTime() ||
      now.getTime() >= due
    )
      reasons.push("County evidence needs rechecking.");
    if (!evidence.source_name.trim() || !/^https:\/\//.test(evidence.source_url))
      reasons.push("County source is missing.");
    if (criteria?.require_road_access && !evidence.road_access_source_url)
      reasons.push("Documented road access required.");
  }
  const amounts = [
    parcel.asking_price,
    parcel.closing_costs,
    parcel.back_taxes,
    parcel.additional_tax_liens,
  ];
  const knownCost = amounts.reduce<number>((total, v) => total + (v ?? 0), 0);
  if (amounts.some((v) => v !== null && (!Number.isFinite(v) || v < 0)))
    reasons.push("Invalid cost data.");
  if (criteria?.max_total_cost != null) {
    if (parcel.asking_price === null) reasons.push("Asking price needed to check budget.");
    else if (knownCost > criteria.max_total_cost)
      reasons.push("Asking price plus known fees exceeds budget.");
  }
  return {
    qualifies: reasons.length === 0,
    reasons,
    recheckAt,
    evidence: evidence ?? null,
    knownCost,
  };
}
