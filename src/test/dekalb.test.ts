import { describe, expect, it } from "vitest";
import {
  calculateAcquisitionCosts,
  classifyDeKalbProperty,
  computeRedemptionDeadline,
  getRedemptionAlertWindow,
  normalizeParcelId,
} from "@/lib/dekalb";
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
    });
  });
});
