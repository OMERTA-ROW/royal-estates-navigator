import { describe, expect, it } from "vitest";
import { calculateAcquisitionCosts, normalizeParcelId } from "@/lib/dekalb";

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
});