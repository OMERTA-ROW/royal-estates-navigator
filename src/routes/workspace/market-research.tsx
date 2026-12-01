import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { AlertTriangle, Calculator } from "lucide-react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { calculateAcquisitionCosts, formatCurrency } from "@/lib/dekalb";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/workspace/market-research")({
  head: () => ({
    meta: [
      { title: "Market Research & Comps — Royalty Estates" },
      { name: "description", content: "DeKalb County residential acquisition cost calculator and MLS/comps source status." },
      { property: "og:title", content: "Market Research & Comps — Royalty Estates" },
      { property: "og:description", content: "DeKalb County residential acquisition cost calculator and MLS/comps source status." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: MarketResearchPage,
});

function MarketResearchPage() {
  const [asking, setAsking] = useState("185000");
  const [rehab, setRehab] = useState("25000");
  const [taxes, setTaxes] = useState("4200");
  const [closing, setClosing] = useState("6500");

  const result = calculateAcquisitionCosts({
    askingPrice: Number(asking),
    estimatedRehab: Number(rehab),
    backTaxes: Number(taxes),
    closingCosts: Number(closing),
  });

  return (
    <WorkspaceShell>
      <div className="mx-auto w-full max-w-4xl space-y-6 px-4 py-6 sm:px-6">
        <h1 className="font-display text-xl font-semibold text-foreground">Market Research &amp; Comps</h1>

        <div className="rounded-xl border border-crown/40 bg-card/80 p-4 text-xs">
          <p className="flex items-center gap-2 font-semibold text-crown">
            <AlertTriangle className="h-4 w-4" />
            MLS / Comparable Sales Feed Not Connected
          </p>
          <p className="mt-1.5 text-muted-foreground">
            FMLS and GAMLS credentials are not connected in this workspace. Royalty Estates will never invent comparable sales, ARV, or rent estimates. Upload exported comp sheets in Documents for AI Stacy to analyze.
          </p>
        </div>

        <section className="rounded-xl border border-border bg-card/80 p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Calculator className="h-4 w-4 text-crown" />
            Standalone Acquisition Cost Calculator
          </h2>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-xs">
              <span className="text-muted-foreground">Fixed Purchase Price ($)</span>
              <Input type="number" min="0" value={asking} onChange={(e) => setAsking(e.target.value)} />
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-muted-foreground">Estimated Rehab ($)</span>
              <Input type="number" min="0" value={rehab} onChange={(e) => setRehab(e.target.value)} />
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-muted-foreground">Delinquent Taxes / Liens ($)</span>
              <Input type="number" min="0" value={taxes} onChange={(e) => setTaxes(e.target.value)} />
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-muted-foreground">Closing &amp; Title Costs ($)</span>
              <Input type="number" min="0" value={closing} onChange={(e) => setClosing(e.target.value)} />
            </label>
          </div>
          <div className="mt-4 rounded-lg border border-border bg-background/70 p-4">
            {result.valid ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Total All-In Basis</p>
                  <p className="font-mono text-xl font-semibold text-crown">{formatCurrency(result.totalAllIn)}</p>
                </div>
                <div className="text-right text-xs text-muted-foreground">
                  <p>Purchase Share: {result.purchaseSharePct}%</p>
                  <p>Rehab + Cure + Closing: {formatCurrency(result.rehabAndCureTotal)}</p>
                </div>
              </div>
            ) : (
              <p className="text-xs text-destructive">{result.error}</p>
            )}
          </div>
        </section>
      </div>
    </WorkspaceShell>
  );
}