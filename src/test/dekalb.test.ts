import { describe, expect, it } from "vitest";
import {
  buildDirectionsUrls,
  buildGoogleListingSearchUrl,
  buildPropertiesCsv,
  calculateAcquisitionCosts,
  classifyDeKalbProperty,
  computeAllInDeedEstimate,
  computeDiscountScore,
  computeEquityAndInvestment,
  computeRedemptionDeadline,
  evaluatePrimeEstate,
  getDaysWithCounty,
  getPriceContactGuidance,
  getRedemptionAlertWindow,
  haversineMiles,
  isQualifyingPrimeEstate,
  normalizeParcelId,
  rankPropertiesByDiscount,
  resolvePriceStatus,
} from "@/lib/dekalb";
import { getCountyRules } from "@/lib/county-rules";
import { parseDrlbListingsHtml } from "@/lib/dekalb-importers.server";

describe("DeKalb County domain rules", () => {
  it("normalizes parcel IDs for deduplication", () => {
    expect(normalizeParcelId("15 178 02 014")).toBe("1517802014");
    expect(normalizeParcelId("15-178-02-014")).toBe("1517802014");
  });

  it("calculates fixed-price all-in acquisition cost accurately", () => {
    const res = calculateAcquisitionCosts({
      askingPrice: 185000,
      estimatedRehab: 25000,
      backTaxes: 4200,
      closingCosts: 6500,
    });
    expect(res.valid).toBe(true);
    expect(res.totalAllIn).toBe(220700);
    expect(res.rehabAndCureTotal).toBe(35700);
  });

  it("rejects negative acquisition cost inputs", () => {
    const res = calculateAcquisitionCosts({
      askingPrice: -1000,
      estimatedRehab: 0,
      backTaxes: 0,
      closingCosts: 0,
    });
    expect(res.valid).toBe(false);
  });

  it("computes Georgia 12-month statutory redemption deadline from tax sale date", () => {
    expect(computeRedemptionDeadline("2025-12-02T00:00:00Z")).toBe("2026-12-02");
    expect(computeRedemptionDeadline(null)).toBeNull();
  });

  it("groups redemption deadlines into 30-, 60-, 90-day and expired alert windows", () => {
    const now = new Date("2026-12-02T00:00:00Z");
    expect(getRedemptionAlertWindow("2026-11-30", now)).toBe("expired");
    expect(getRedemptionAlertWindow("2026-12-20", now)).toBe("30d");
    expect(getRedemptionAlertWindow("2027-01-20", now)).toBe("60d");
    expect(getRedemptionAlertWindow("2027-02-20", now)).toBe("90d");
    expect(getRedemptionAlertWindow("2027-06-01", now)).toBeNull();
  });

  it("auto-classifies Land Bank, County-Owned, Tax-Sale, and Delinquent parcels", () => {
    const now = new Date("2026-12-02T00:00:00Z");
    expect(
      classifyDeKalbProperty({ sourceKind: "land_bank", underLegalReview: false }).readiness_bucket,
    ).toBe("ready_now");
    expect(
      classifyDeKalbProperty({ sourceKind: "land_bank", underLegalReview: true }).readiness_bucket,
    ).toBe("1_90_days");
    expect(
      classifyDeKalbProperty({ sourceKind: "county_owned", instrumentCode: "WD" }).title_instrument,
    ).toBe("clear_title");
    expect(
      classifyDeKalbProperty({ sourceKind: "tax_sale", redemptionDeadline: "2026-12-20", now }),
    ).toMatchObject({ readiness_bucket: "1_90_days", title_instrument: "redemption" });
    expect(
      classifyDeKalbProperty({ sourceKind: "tax_sale", redemptionDeadline: "2026-11-01", now }),
    ).toMatchObject({ readiness_bucket: "ready_now", title_instrument: "deed" });
    expect(classifyDeKalbProperty({ sourceKind: "delinquent_tax" })).toMatchObject({
      readiness_bucket: "91_365_days",
      title_instrument: "lien",
    });
  });

  it("parses DeKalb Regional Land Bank HTML property listings", () => {
    const sampleHtml = `
      <p>*UNDER LEGAL REVIEW</p>
      <p>*1684 LIBERTY VALLEY, DECATUR, GA 30032</p>
      <p><strong>PARCEL ID 15 188 01 094</strong></p>
    `;
    const parsed = parseDrlbListingsHtml(sampleHtml);
    expect(parsed).toHaveLength(1);
    expect(parsed[0]).toEqual({
      parcelId: "15 188 01 094",
      address: "1684 LIBERTY VALLEY",
      city: "DECATUR",
      zip: "30032",
      underLegalReview: true,
      listedPrice: null,
    });
  });

  it("computes pennies-on-the-dollar discount score and marks missing values unverified", () => {
    expect(
      computeDiscountScore({ askingPrice: 40000, backTaxes: 5000, assessedValue: 200000 }),
    ).toMatchObject({
      acquisitionCost: 40000,
      assessedValue: 200000,
      discountPct: 80,
      centsOnDollar: 20,
      label: "80% off (20¢/$)",
    });

    // Falls back to backTaxes when askingPrice is missing
    expect(
      computeDiscountScore({ askingPrice: null, backTaxes: 10000, assessedValue: 100000 }),
    ).toMatchObject({
      acquisitionCost: 10000,
      discountPct: 90,
      centsOnDollar: 10,
    });

    // Never invents values when cost or assessed value is missing
    expect(
      computeDiscountScore({ askingPrice: null, backTaxes: null, assessedValue: 150000 }).label,
    ).toBe("Unverified");
    expect(
      computeDiscountScore({ askingPrice: 50000, backTaxes: null, assessedValue: null }).label,
    ).toBe("Unverified");
  });

  it("ranks ready_now properties first, then biggest discount descending", () => {
    const ranked = rankPropertiesByDiscount([
      {
        id: "a",
        readiness_bucket: "1_90_days",
        asking_price: 20000,
        back_taxes: null,
        assessed_value: 200000,
      },
      {
        id: "b",
        readiness_bucket: "ready_now",
        asking_price: null,
        back_taxes: null,
        assessed_value: 150000,
      },
      {
        id: "c",
        readiness_bucket: "ready_now",
        asking_price: 50000,
        back_taxes: null,
        assessed_value: 200000,
      },
      {
        id: "d",
        readiness_bucket: "ready_now",
        asking_price: 20000,
        back_taxes: null,
        assessed_value: 200000,
      },
    ]);
    expect(ranked.map((r) => r.id)).toEqual(["d", "c", "b", "a"]);
  });

  it("builds CSV export, Google listing search, directions URLs, and distance", () => {
    const csv = buildPropertiesCsv([
      {
        parcel_id: "15 188 01 094",
        address: "1684 LIBERTY VALLEY",
        city: "Decatur",
        state: "GA",
        zip: "30032",
        readiness_bucket: "ready_now",
        title_instrument: "deed",
        acquisition_mode: "Land Bank Direct Application",
        asking_price: 25000,
        back_taxes: null,
        assessed_value: 125000,
        redemption_deadline: "2026-12-31",
        source_name: "DRLBA",
        source_url: "https://drlb.org/property-listings",
        retrieved_at: "2026-12-02T19:00:00Z",
      },
    ]);
    expect(csv).toContain("Discount Score");
    expect(csv).toContain("80% off (20¢/$)");
    expect(csv).toContain("https://drlb.org/property-listings");

    expect(buildGoogleListingSearchUrl("1684 LIBERTY VALLEY", "Decatur", "GA")).toContain(
      "google.com/search?q=",
    );
    const dirs = buildDirectionsUrls({
      address: "1684 LIBERTY VALLEY",
      latitude: 33.77,
      longitude: -84.29,
    });
    expect(dirs.google).toContain("google.com/maps/dir/");
    expect(dirs.apple).toContain("maps.apple.com/");
    expect(haversineMiles(33.7748, -84.2963, 33.7748, -84.2963)).toBe(0);
  });

  it("tags Prime Estates and lists remaining steps transparently", () => {
    const landBank = evaluatePrimeEstate({
      readiness_bucket: "ready_now",
      title_instrument: "deed",
      acquisition_mode: "Land Bank Direct Application (Non-Auction)",
      promotion_eligible: true,
    });
    expect(landBank.isPrimeEstate).toBe(true);
    expect(landBank.remainingSteps.some((s) => s.includes("board approval"))).toBe(true);

    const taxDeed = evaluatePrimeEstate({
      readiness_bucket: "1_90_days",
      title_instrument: "redemption",
      acquisition_mode: "Tax-Deed (Redemption Ending ≤90 Days)",
      promotion_eligible: true,
      redemption_deadline: "2026-12-20",
    });
    expect(taxDeed.isPrimeEstate).toBe(true);
    expect(taxDeed.remainingSteps.some((s) => s.includes("Quiet Title"))).toBe(true);

    const watchlist = evaluatePrimeEstate({
      readiness_bucket: "91_365_days",
      title_instrument: "lien",
      acquisition_mode: "Delinquent-Tax Pre-Sale Watchlist",
    });
    expect(watchlist.isPrimeEstate).toBe(false);
  });

  it("computes Minimum Investment and Estimated Equity without inventing unknowns", () => {
    const res = computeEquityAndInvestment({
      askingPrice: 40000,
      backTaxes: 3000,
      closingCosts: 2000,
      titleClearingCost: 5000,
      assessedValue: 180000,
      titleInstrument: "deed",
    });
    expect(res.totalMinimumInvestment).toBe(50000);
    expect(res.estimatedEquity).toBe(130000);
    expect(res.hasUnverifiedSteps).toBe(false);

    const unverified = computeEquityAndInvestment({
      askingPrice: null,
      backTaxes: null,
      closingCosts: null,
      assessedValue: 180000,
      titleInstrument: "deed",
    });
    expect(unverified.totalMinimumInvestment).toBeNull();
    expect(unverified.estimatedEquity).toBeNull();
    expect(unverified.hasUnverifiedSteps).toBe(true);
  });

  it("resolves price status and provides exact county contact guidance when unverified", () => {
    expect(resolvePriceStatus({ priceStatus: "verified", askingPrice: 45000 })).toBe("verified");
    expect(resolvePriceStatus({ priceStatus: "owner_entered", askingPrice: 38000 })).toBe(
      "owner_entered",
    );
    expect(resolvePriceStatus({ priceStatus: "unverified", backTaxes: 4200 })).toBe("estimated");
    expect(resolvePriceStatus({ priceStatus: "unverified", askingPrice: null })).toBe("unverified");

    const drlb = getPriceContactGuidance({
      sourceName: "DeKalb Regional Land Bank Authority (DRLBA)",
    });
    expect(drlb.phone).toBe("(404) 371-2041");
    expect(drlb.url).toContain("drlb.org");

    const county = getPriceContactGuidance({
      sourceName: "DeKalb County GIS — County-Owned Property",
    });
    expect(county.phone).toBe("(404) 371-2257");

    const tax = getPriceContactGuidance({
      sourceName: "DeKalb County GIS — Delinquent Tax & Tax-Sale Parcels",
    });
    expect(tax.phone).toBe("(404) 298-4000");
  });

  it("filters qualifying Prime Estates, computes days with county, all-in deed estimate, and county rules", () => {
    const now = new Date("2026-12-02T00:00:00Z");
    expect(
      isQualifyingPrimeEstate(
        {
          is_post_auction_leftover: true,
          scheduled_for_auction: false,
          redemption_status: "over",
        },
        now,
      ).qualifies,
    ).toBe(true);

    expect(
      isQualifyingPrimeEstate(
        {
          is_post_auction_leftover: false,
          scheduled_for_auction: false,
          redemption_status: "over",
        },
        now,
      ).qualifies,
    ).toBe(false);

    expect(
      isQualifyingPrimeEstate(
        {
          is_post_auction_leftover: true,
          scheduled_for_auction: true,
          redemption_status: "over",
        },
        now,
      ).qualifies,
    ).toBe(false);

    expect(getDaysWithCounty("2025-12-02", now)).toBe(365);

    const est = computeAllInDeedEstimate({
      askingPrice: 30000,
      backTaxes: 2000,
      additionalTaxLiens: 1500,
      closingCosts: 2500,
      priceStatus: "owner_entered",
      titleInstrument: "deed",
    });
    expect(est.estimatedAllIn).toBe(36000);
    expect(est.confidence).toBe("Estimated");
    expect(est.unconfirmedItems).toContain("Other liens (Check GSCCCA before buying)");

    const rules = getCountyRules("DeKalb County, GA");
    expect(rules.redemptionLengthMonths).toBe(12);
    expect(rules.leftoverInventoryHolders).toContain("DeKalb Regional Land Bank Authority (DRLBA)");
  });
});
