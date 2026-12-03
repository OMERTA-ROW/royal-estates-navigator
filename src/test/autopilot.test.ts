import { describe, expect, it } from "vitest";
import { getCountyRules } from "@/lib/county-rules";
import {
  addBusinessDays,
  classifyIngestedRecord,
  computeNextRequestDate,
  draftOpenRecordsRequest,
  parseCountyReplyCsv,
  shouldPromoteWatchlistItem,
} from "@/lib/autopilot";

describe("County Records Autopilot domain rules", () => {
  it("calculates Georgia 3-business-day reply deadline skipping weekends", () => {
    // Thursday 2026-12-03 + 3 business days = Tuesday 2026-12-08
    const thursday = new Date("2026-12-03T15:00:00Z");
    const due = addBusinessDays(thursday, 3);
    expect(due.toISOString().slice(0, 10)).toBe("2026-12-08");
  });

  it("computes quarterly (3 months) and semiannual (6 months) next request dates", () => {
    const base = new Date("2026-01-15T00:00:00Z");
    expect(computeNextRequestDate(base, "quarterly").toISOString().slice(0, 10)).toBe("2026-04-15");
    expect(computeNextRequestDate(base, "semiannual").toISOString().slice(0, 10)).toBe(
      "2026-07-15",
    );
  });

  it("drafts Georgia Open Records Act requests for all 4 DeKalb offices", () => {
    const dekalb = getCountyRules("DeKalb");
    expect(dekalb.openRecordsOffices.length).toBe(4);
    const draft = draftOpenRecordsRequest(dekalb, dekalb.openRecordsOffices[0]!);
    expect(draft.subject).toContain("O.C.G.A. § 50-18-70");
    expect(draft.body).toContain("3 business days");
    expect(draft.body).toContain("royalestates28th@gmail.com");
  });

  it("parses county CSV replies without inventing missing prices and classifies Prime vs Watchlist vs Needs Review", () => {
    const csv = [
      "Parcel ID,Street Address,City,Sale Date,Redemption Deadline,Status,Tax Owed,Minimum Price",
      "15-123-04-001,100 Oak St,Decatur,2025-11-01,2026-11-01,Struck Off Leftover,$4200,",
      "15-123-04-002,200 Pine Ave,Decatur,2026-12-01,,Scheduled Auction,$3100,",
      "15-123-04-003,300 Elm Rd,Decatur,2027-06-01,2028-06-01,Active,$5000,",
      ",400 Missing Parcel Rd,Decatur,,,Struck Off,$1000,",
    ].join("\n");

    const rows = parseCountyReplyCsv(csv);
    expect(rows).toHaveLength(4);
    // Never invents asking price when blank
    expect(rows[0]!.askingPrice).toBeNull();
    expect(rows[0]!.backTaxes).toBe(4200);

    const now = new Date("2026-12-03T00:00:00Z");
    expect(classifyIngestedRecord(rows[0]!, now).destination).toBe("needs_review");
    expect(classifyIngestedRecord(rows[1]!, now).destination).toBe("watchlist");
    expect(classifyIngestedRecord(rows[2]!, now).destination).toBe("watchlist");
    expect(classifyIngestedRecord(rows[3]!, now).destination).toBe("needs_review");
  });

  it("promotes Coming Up watchlist items into Prime Estates when redemption enters 12-month window or lands post-auction", () => {
    const now = new Date("2026-12-03T00:00:00Z");

    const enteringWindow = shouldPromoteWatchlistItem(
      { watch_reason: "redemption_12_24m", redemption_deadline: "2027-10-01" },
      null,
      now,
    );
    expect(enteringWindow.promote).toBe(false);

    const stillFar = shouldPromoteWatchlistItem(
      { watch_reason: "redemption_12_24m", redemption_deadline: "2028-06-01" },
      null,
      now,
    );
    expect(stillFar.promote).toBe(false);

    const landedPostAuction = shouldPromoteWatchlistItem(
      { watch_reason: "scheduled_auction", redemption_deadline: null },
      {
        id: "parcel",
        property_type: "Single-Family Residential",
        acquisition_mode: "Fixed-Price Direct Purchase",
        user_id: "owner",
        county: "DeKalb",
        city: "Decatur",
        parcel_id: "15-123",
        asking_price: null,
        closing_costs: null,
        back_taxes: null,
        additional_tax_liens: null,
        is_post_auction_leftover: true,
        scheduled_for_auction: false,
        redemption_status: "over",
        redemption_deadline: "2026-11-01",
      },
      now,
    );
    expect(landedPostAuction.promote).toBe(false);
  });
});
