import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CountyPostSalePreview } from "@/components/CountyPostSalePreview";
import { COUNTY_RULES_REGISTRY } from "@/lib/county-rules";
import { buildPostSaleRequestDraft, getTrackedDeadline } from "@/lib/county-post-sale";

describe("county post-sale follow-up foundations", () => {
  it("previews the county request without enabling sending", () => {
    const county = COUNTY_RULES_REGISTRY["dekalb_ga"]!;
    const draft = buildPostSaleRequestDraft(county);
    expect(draft.body).toContain("post-sale options");
    expect(draft.body).toContain("parcel IDs, addresses, sale dates, and recorded outcomes");
    expect(draft.body).toContain("link");
    expect(draft.body).not.toMatch(/direct purchase/i);

    render(<CountyPostSalePreview />);
    expect(
      screen.getByText(/Sending, approval, list evaluation, and scheduling are not configured/),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /send|approve/i })).not.toBeInTheDocument();
  });

  it("surfaces an eligible documented deadline as time passes without another import", () => {
    const property = {
      redemption_deadline: "2027-01-02",
      redemption_status: "open",
      redemption_status_source: "Estimated from recorded tax sale",
      tax_sale_source_url: "https://example.test/tax-sale",
      is_post_auction_leftover: true,
      scheduled_for_auction: false,
    };
    expect(getTrackedDeadline(property, new Date("2026-01-01T12:00:00Z"))).toBeNull();
    expect(getTrackedDeadline(property, new Date("2026-01-02T12:00:00Z"))).toBe(365);
    expect(getTrackedDeadline(property, new Date("2027-01-01T12:00:00Z"))).toBe(1);
    expect(getTrackedDeadline(property, new Date("2027-01-02T12:00:00Z"))).toBeNull();
    expect(
      getTrackedDeadline(
        { ...property, scheduled_for_auction: true },
        new Date("2026-01-02T12:00:00Z"),
      ),
    ).toBeNull();
    expect(
      getTrackedDeadline(
        { ...property, is_post_auction_leftover: false },
        new Date("2026-01-02T12:00:00Z"),
      ),
    ).toBeNull();
    expect(
      getTrackedDeadline(
        { ...property, redemption_status_source: null, tax_sale_source_url: null },
        new Date("2026-01-02T12:00:00Z"),
      ),
    ).toBeNull();
  });
});
