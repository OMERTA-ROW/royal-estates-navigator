import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { StacyMessageContent } from "@/components/StacyMessageContent";
import { getStacyOpenUIPrompt, validateOpenUIResponse } from "@/lib/openui-library";

const VALID_OPENUI_PAYLOAD = `
root = SummaryPanel("DeKalb Verification Snapshot", "Residential fixed-price check", [status1, list1, note1])
status1 = StatusCard("Readiness Bucket", "1-90 Days", "pending", "Awaiting GSCCCA deed verification")
list1 = InfoList("Next Steps", [item1, item2])
item1 = InfoListItem("DeKalb Tax Commissioner", "(404) 298-4000", "Verify delinquent tax balance")
item2 = InfoListItem("Superior Court Clerk", "Manual PDF import", "Check for open FiFa or redemption notices")
note1 = SummarySection("Title Summary", "Distinguish clear title from tax deed or redemption period before pricing.", "No live MLS or GSCCCA feed connected.")
`.trim();

describe("OpenUI integration", () => {
  it("renders valid allowlisted OpenUI status cards, lists, and summaries", () => {
    const check = validateOpenUIResponse(VALID_OPENUI_PAYLOAD);
    expect(check.isOpenUI).toBe(true);

    render(<StacyMessageContent content={VALID_OPENUI_PAYLOAD} />);

    expect(
      screen.getByRole("region", { name: "DeKalb Verification Snapshot" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("article", { name: "Readiness Bucket" })).toBeInTheDocument();
    expect(screen.getByText("1-90 Days")).toBeInTheDocument();
    expect(screen.getByText("DeKalb Tax Commissioner")).toBeInTheDocument();
    expect(screen.getByText("No live MLS or GSCCCA feed connected.")).toBeInTheDocument();
  });

  it("renders plain Markdown chat without invoking OpenUI", () => {
    const plain = "**DeKalb Checklist**: Verify parcel ID in qPublic before pricing.";
    expect(validateOpenUIResponse(plain).isOpenUI).toBe(false);

    render(<StacyMessageContent content={plain} />);
    expect(screen.getByText("DeKalb Checklist")).toBeInTheDocument();
    expect(screen.getByText(/Verify parcel ID in qPublic/)).toBeInTheDocument();
  });

  it("falls back to readable Markdown for invalid or untrusted OpenUI payloads", () => {
    const invalidPayload = `root = UnknownDangerWidget("<script>alert(1)</script>")`;
    expect(validateOpenUIResponse(invalidPayload).isOpenUI).toBe(false);

    const { container } = render(<StacyMessageContent content={invalidPayload} />);
    expect(container.querySelector("script")).toBeNull();
    expect(screen.getByText(/UnknownDangerWidget/)).toBeInTheDocument();
  });

  it("generates the official OpenUI component library prompt", () => {
    const prompt = getStacyOpenUIPrompt();
    expect(prompt).toContain("SummaryPanel");
    expect(prompt).toContain("StatusCard");
    expect(prompt).toContain("InfoList");
  });
});
