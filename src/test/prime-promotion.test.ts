import { describe, expect, it } from "vitest";
import {
  evaluatePromotion,
  INITIAL_ELIGIBLE_COUNTIES,
  type CountyEvidence,
  type PrimeCriteria,
  type PromotionParcel,
} from "@/lib/prime-promotion";
import { shouldPromoteWatchlistItem } from "@/lib/autopilot";

const now = new Date("2026-12-03T12:00:00Z");
const parcel: PromotionParcel = {
  id: "parcel-a",
  user_id: "owner-a",
  county: "DeKalb County, GA",
  city: "Decatur",
  property_type: "Single-Family Residential",
  acquisition_mode: "Fixed-Price Direct Purchase",
  parcel_id: "15-123-04-001",
  asking_price: 10000,
  closing_costs: 500,
  back_taxes: 1000,
  additional_tax_liens: 200,
  is_post_auction_leftover: true,
  scheduled_for_auction: false,
  redemption_status: "over",
  redemption_deadline: null,
};
const criteria: PrimeCriteria = {
  user_id: "owner-a",
  eligible_areas: ["DeKalb"],
  max_total_cost: null,
  require_road_access: false,
  recheck_days: 30,
  configured: true,
  updated_at: now.toISOString(),
};
const evidence: CountyEvidence = {
  id: "evidence-a",
  user_id: "owner-a",
  property_id: "parcel-a",
  county: "DeKalb",
  parcel_id: "1512304001",
  source_name: "County direct purchase confirmation",
  source_url: "https://dekalbcountyga.gov/",
  direct_purchase_status: "available",
  verified_at: "2026-12-01T12:00:00Z",
  expires_at: null,
  road_access_source_url: null,
  recorded_at: "2026-12-01T12:00:00Z",
};
const check = (changes: Partial<CountyEvidence> = {}, ownerCriteria = criteria) =>
  evaluatePromotion(parcel, ownerCriteria, [{ ...evidence, ...changes }], now);

describe("Current county evidence promotion", () => {
  it("promotes a qualifying parcel with current county evidence and saved criteria", () => {
    expect(check().qualifies).toBe(true);
    expect(
      shouldPromoteWatchlistItem(
        { watch_reason: "scheduled_auction", redemption_deadline: null },
        parcel,
        now,
        criteria,
        [evidence],
      ).promote,
    ).toBe(true);
  });
  it("uses a 30-day recheck by default and excludes evidence at the boundary", () => {
    expect(check().recheckAt).toBe("2026-12-31T12:00:00.000Z");
    expect(check({ verified_at: "2026-11-03T12:00:00Z" }).qualifies).toBe(false);
  });
  it("uses a configurable shorter interval", () => {
    expect(check({}, { ...criteria, recheck_days: 2 }).qualifies).toBe(false);
  });
  it("expires on the county expiration date when sooner", () => {
    expect(check({ expires_at: now.toISOString() }).qualifies).toBe(false);
    expect(check({ expires_at: "2026-12-04T00:00:00Z" }).recheckAt).toBe(
      "2026-12-04T00:00:00.000Z",
    );
  });
  it("excludes confirmed sold parcels", () => {
    expect(check({ direct_purchase_status: "sold" }).qualifies).toBe(false);
  });
  it("excludes confirmed withdrawn parcels", () => {
    expect(check({ direct_purchase_status: "withdrawn" }).qualifies).toBe(false);
  });
  it("excludes unverified parcels", () => {
    expect(check({ direct_purchase_status: "unverified" }).qualifies).toBe(false);
  });
  it("never promotes without evidence", () => {
    expect(evaluatePromotion(parcel, criteria, [], now).qualifies).toBe(false);
  });
  it("keeps budget unset until chosen; includes known fees when a cap is saved", () => {
    expect(criteria.max_total_cost).toBeNull();
    expect(check().knownCost).toBe(11700);
    expect(check({}, { ...criteria, max_total_cost: 11700 }).qualifies).toBe(true);
    expect(check({}, { ...criteria, max_total_cost: 11699 }).qualifies).toBe(false);
    expect(
      evaluatePromotion(
        { ...parcel, asking_price: null },
        { ...criteria, max_total_cost: 11700 },
        [evidence],
        now,
      ).qualifies,
    ).toBe(false);
  });
  it("starts with DeKalb County Georgia only", () => {
    expect(INITIAL_ELIGIBLE_COUNTIES).toEqual(["DeKalb County Georgia"]);
  });
  it("requires a saved eligible county, not a matching city", () => {
    expect(check({}, { ...criteria, eligible_areas: ["Fulton"] }).qualifies).toBe(false);
    expect(check({}, { ...criteria, configured: false }).qualifies).toBe(false);
    expect(check({}, { ...criteria, eligible_areas: ["Decatur"] }).qualifies).toBe(false);
  });
  it("includes eligible parcels throughout DeKalb regardless of city", () => {
    for (const city of ["Decatur", "Stone Mountain", "Dunwoody", "Lithonia", ""]) {
      expect(
        evaluatePromotion(
          { ...parcel, city },
          { ...criteria, eligible_areas: INITIAL_ELIGIBLE_COUNTIES },
          [evidence],
          now,
        ).qualifies,
      ).toBe(true);
    }
  });
  it("allows the owner to add another county later", () => {
    const fulton = { ...parcel, county: "Fulton County, GA" };
    const fultonEvidence = { ...evidence, county: "Fulton County, GA" };
    expect(evaluatePromotion(fulton, criteria, [fultonEvidence], now).qualifies).toBe(false);
    expect(
      evaluatePromotion(
        fulton,
        { ...criteria, eligible_areas: [...INITIAL_ELIGIBLE_COUNTIES, "Fulton County Georgia"] },
        [fultonEvidence],
        now,
      ).qualifies,
    ).toBe(true);
  });
  it("requires documented road access only when saved as required", () => {
    expect(check({}, { ...criteria, require_road_access: true }).qualifies).toBe(false);
    expect(
      check(
        { road_access_source_url: "https://dekalbcountyga.gov/record" },
        { ...criteria, require_road_access: true },
      ).qualifies,
    ).toBe(true);
  });
  it("requires a residential house and fixed-price direct purchase", () => {
    for (const property_type of [
      "Vacant Residential Land",
      "Residential-Zoned County Property",
      "Commercial",
      "Unverified",
    ]) {
      expect(
        evaluatePromotion({ ...parcel, property_type }, criteria, [evidence], now).qualifies,
      ).toBe(false);
    }
    expect(
      evaluatePromotion(
        { ...parcel, acquisition_mode: "Auction bidding" },
        criteria,
        [evidence],
        now,
      ).qualifies,
    ).toBe(false);
  });
  it("isolates criteria and evidence between owners", () => {
    expect(check({ user_id: "owner-b" }).qualifies).toBe(false);
    expect(check({}, { ...criteria, user_id: "owner-b" }).qualifies).toBe(false);
  });
  it("requires matching parcel and county identifiers", () => {
    expect(check({ parcel_id: "different" }).qualifies).toBe(false);
    expect(check({ county: "Fulton" }).qualifies).toBe(false);
  });
  it("new sold evidence supersedes earlier availability without deleting its history", () => {
    const history = [
      evidence,
      {
        ...evidence,
        id: "evidence-b",
        direct_purchase_status: "sold",
        recorded_at: now.toISOString(),
      },
    ];
    expect(evaluatePromotion(parcel, criteria, history, now).qualifies).toBe(false);
    expect(history).toHaveLength(2);
  });
  it("does not promote future-dated evidence or upcoming auctions", () => {
    expect(check({ verified_at: "2026-12-04T12:00:00Z" }).qualifies).toBe(false);
    expect(
      evaluatePromotion({ ...parcel, scheduled_for_auction: true }, criteria, [evidence], now)
        .qualifies,
    ).toBe(false);
  });
});
