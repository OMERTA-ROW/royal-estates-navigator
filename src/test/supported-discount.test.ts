import { describe, expect, it } from "vitest";
import { supportedDiscount } from "@/lib/supported-discount";

const sourced = {
  asking_price: 20000,
  back_taxes: null,
  assessed_value: 100000,
  price_status: "verified",
  price_source_url: "https://drlb.org/property-listings",
  source_url: "https://dekalbcountyga.gov/record",
};
describe("Discount provenance", () => {
  it("calculates discounts from sourced values", () => {
    expect(supportedDiscount(sourced)?.discountPct).toBe(80);
  });
  it("omits discounts with missing price or assessment", () => {
    expect(supportedDiscount({ ...sourced, asking_price: null })).toBeNull();
    expect(supportedDiscount({ ...sourced, assessed_value: null })).toBeNull();
  });
  it("omits discounts with no assessment or price source", () => {
    expect(supportedDiscount({ ...sourced, source_url: null })).toBeNull();
    expect(supportedDiscount({ ...sourced, price_source_url: null })).toBeNull();
    expect(supportedDiscount({ ...sourced, price_status: "unverified" })).toBeNull();
  });
  it("preserves an owner-entered price against a sourced assessment", () => {
    expect(
      supportedDiscount({ ...sourced, price_status: "owner_entered", price_source_url: null })
        ?.discountPct,
    ).toBe(80);
  });
});
