import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowLeft,
  ExternalLink,
  Calculator,
  Navigation,
  Search,
  Crown,
  ChevronDown,
  ChevronRight,
  FileText,
} from "lucide-react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import {
  LEGAL_DISCLAIMER,
  PRICE_STATUS_LABELS,
  READINESS_BUCKETS,
  REDEMPTION_STATUS_LABELS,
  TITLE_INSTRUMENTS,
  buildDirectionsUrls,
  buildGoogleListingSearchUrl,
  calculateAcquisitionCosts,
  computeAllInDeedEstimate,
  computeDiscountScore,
  computeEquityAndInvestment,
  evaluatePrimeEstate,
  formatCurrency,
  formatTimestamp,
  getDaysWithCounty,
  getPriceContactGuidance,
  resolvePriceStatus,
  type RedemptionStatus,
} from "@/lib/dekalb";
import { getCountyRules } from "@/lib/county-rules";
import { getPropertyStreetView } from "@/lib/dekalb-geo.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { getPromotionState } from "@/lib/prime-promotion.functions";
import { evaluatePromotion } from "@/lib/prime-promotion";

export const Route = createFileRoute("/workspace/properties/$propertyId")({
  head: () => ({
    meta: [
      { title: "Property Detail — Royalty Estates" },
      {
        name: "description",
        content:
          "DeKalb County residential property detail, title status, and acquisition cost calculator.",
      },
      { property: "og:title", content: "Property Detail — Royalty Estates" },
      {
        property: "og:description",
        content:
          "DeKalb County residential property detail, title status, and acquisition cost calculator.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: PropertyDetailPage,
});

function PropertyDetailPage() {
  const { propertyId } = Route.useParams();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const fetchStreetView = useServerFn(getPropertyStreetView);
  const fetchPromotion = useServerFn(getPromotionState);
  const { data: promotion } = useQuery({
    queryKey: ["prime-promotion", user?.id],
    enabled: !!user?.id,
    queryFn: () => fetchPromotion(),
    refetchInterval: 30_000,
  });

  const { data: property, isLoading } = useQuery({
    queryKey: ["property", propertyId],
    enabled: !!user?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("properties")
        .select("*")
        .eq("id", propertyId)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const { data: streetView } = useQuery({
    queryKey: ["street-view", property?.id, property?.address],
    enabled: !!user?.id && !!property?.address && !property.address.includes("Address Unverified"),
    staleTime: 1000 * 60 * 30,
    queryFn: () =>
      fetchStreetView({
        data: {
          address: property!.address,
          city: property!.city,
          state: property!.state,
        },
      }),
  });

  const [asking, setAsking] = useState<string>("");
  const [rehab, setRehab] = useState<string>("");
  const [taxes, setTaxes] = useState<string>("");
  const [extraLiens, setExtraLiens] = useState<string>("");
  const [closing, setClosing] = useState<string>("");
  const [titleClear, setTitleClear] = useState<string>("");
  const [expandedSteps, setExpandedSteps] = useState<Record<string, boolean>>({
    purchase_or_payoff: true,
  });

  const effectiveAsking = asking !== "" ? Number(asking) : Number(property?.asking_price ?? 0);
  const effectiveRehab = rehab !== "" ? Number(rehab) : Number(property?.estimated_rehab ?? 0);
  const effectiveTaxes = taxes !== "" ? Number(taxes) : Number(property?.back_taxes ?? 0);
  const effectiveExtraLiens =
    extraLiens !== "" ? Number(extraLiens) : Number(property?.additional_tax_liens ?? 0);
  const effectiveClosing = closing !== "" ? Number(closing) : Number(property?.closing_costs ?? 0);
  const effectiveTitleClear = titleClear !== "" ? Number(titleClear) : null;

  const calc = calculateAcquisitionCosts({
    askingPrice: effectiveAsking,
    estimatedRehab: effectiveRehab,
    backTaxes: effectiveTaxes,
    closingCosts: effectiveClosing,
  });

  const decision =
    property && promotion
      ? evaluatePromotion(property, promotion.criteria, promotion.evidence)
      : null;
  const primeStatus = property
    ? evaluatePrimeEstate({ ...property, promotion_eligible: decision?.qualifies === true })
    : null;
  const priceStatus = property
    ? resolvePriceStatus({
        priceStatus: property.price_status,
        askingPrice: effectiveAsking > 0 ? effectiveAsking : null,
        backTaxes: effectiveTaxes > 0 ? effectiveTaxes : null,
      })
    : "unverified";
  const priceContact = property
    ? getPriceContactGuidance({
        sourceName: property.source_name,
        acquisitionMode: property.acquisition_mode,
        titleInstrument: property.title_instrument,
      })
    : null;
  const countyRules = getCountyRules(property?.county);
  const allInEstimate = property
    ? computeAllInDeedEstimate({
        askingPrice: effectiveAsking > 0 ? effectiveAsking : null,
        backTaxes: effectiveTaxes > 0 ? effectiveTaxes : null,
        additionalTaxLiens: effectiveExtraLiens > 0 ? effectiveExtraLiens : null,
        closingCosts: effectiveClosing > 0 ? effectiveClosing : null,
        titleClearingCost: effectiveTitleClear,
        priceStatus: property.price_status,
        titleInstrument: property.title_instrument,
      })
    : null;
  const daysWithCounty = property ? getDaysWithCounty(property.tax_sale_date) : null;

  const equityModel = property
    ? computeEquityAndInvestment({
        askingPrice: effectiveAsking > 0 ? effectiveAsking : null,
        backTaxes: effectiveTaxes > 0 ? effectiveTaxes : null,
        closingCosts: effectiveClosing > 0 ? effectiveClosing : null,
        titleClearingCost: effectiveTitleClear,
        assessedValue: property.assessed_value,
        titleInstrument: property.title_instrument,
      })
    : null;

  function toggleStep(id: string) {
    setExpandedSteps((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  function revealNextStep() {
    if (!equityModel) return;
    const next = equityModel.steps.find((s) => !expandedSteps[s.id]);
    if (next) {
      setExpandedSteps((prev) => ({ ...prev, [next.id]: true }));
    }
  }

  async function saveCosts() {
    if (!property || !calc.valid) {
      toast.error(calc.error ?? "Invalid cost values.");
      return;
    }
    const nowIso = new Date().toISOString();
    const nextAsking = effectiveAsking > 0 ? effectiveAsking : null;
    const nextTaxes = effectiveTaxes > 0 ? effectiveTaxes : null;
    const nextExtraLiens = effectiveExtraLiens > 0 ? effectiveExtraLiens : null;
    const nextClosing = effectiveClosing > 0 ? effectiveClosing : null;
    const nextPriceStatus =
      nextAsking !== null ? "owner_entered" : nextTaxes !== null ? "estimated" : "unverified";

    const { error } = await supabase
      .from("properties")
      .update({
        asking_price: nextAsking,
        estimated_rehab: effectiveRehab,
        back_taxes: nextTaxes,
        additional_tax_liens: nextExtraLiens,
        closing_costs: nextClosing,
        price_status: nextPriceStatus,
        price_source:
          nextPriceStatus === "owner_entered"
            ? "Owner-entered"
            : nextPriceStatus === "estimated"
              ? "Tax payoff estimate"
              : null,
        price_source_url: null,
        price_retrieved_at: nextPriceStatus !== "unverified" ? nowIso : null,
        updated_at: nowIso,
      })
      .eq("id", property.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(
      nextPriceStatus === "owner_entered"
        ? "Owner-entered price and costs saved"
        : "Acquisition cost numbers saved",
    );
    await queryClient.invalidateQueries({ queryKey: ["property", propertyId] });
    await queryClient.invalidateQueries({ queryKey: ["properties"] });
  }

  return (
    <WorkspaceShell>
      <div className="mx-auto w-full max-w-4xl space-y-6 px-4 py-6 sm:px-6">
        <Link
          to="/workspace/prime-index"
          className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Prime Property Index
        </Link>

        {isLoading ? (
          <p className="text-xs text-muted-foreground">Loading property...</p>
        ) : !property ? (
          <p className="text-xs text-muted-foreground">
            Property not found or requires owner sign-in.
          </p>
        ) : (
          <>
            <div className="rounded-xl border border-border bg-card/80 p-5">
              <h1 className="font-display text-xl font-semibold text-foreground">
                {property.address}
              </h1>
              <p className="mt-1 font-mono text-xs text-muted-foreground">
                Parcel {property.parcel_id} • {property.city}, {property.state} • {property.county}
              </p>
              <div className="mt-3 flex flex-wrap gap-2 text-xs">
                {primeStatus?.isPrimeEstate && (
                  <span className="inline-flex items-center gap-1 rounded border border-crown/50 bg-crown/15 px-2.5 py-1 font-semibold text-crown">
                    <Crown className="h-3.5 w-3.5" /> Prime Estate
                  </span>
                )}
                <span className="rounded bg-accent px-2.5 py-1 text-accent-foreground">
                  {READINESS_BUCKETS.find((b) => b.value === property.readiness_bucket)?.label}
                </span>
                <span className="rounded border border-border px-2.5 py-1 text-foreground">
                  {TITLE_INSTRUMENTS.find((t) => t.value === property.title_instrument)?.label}
                </span>
                <span className="rounded border border-border px-2.5 py-1 text-muted-foreground">
                  {property.acquisition_mode}
                </span>
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
                <span>Retrieved: {formatTimestamp(property.retrieved_at)}</span>
                {property.source_url && (
                  <a
                    href={property.source_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-crown hover:underline"
                  >
                    Official Source <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
                <a
                  href={buildGoogleListingSearchUrl(
                    property.address,
                    property.city,
                    property.state,
                  )}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-foreground hover:text-crown hover:underline"
                >
                  <Search className="h-3.5 w-3.5" /> Google Listings
                </a>
                <a
                  href={
                    buildDirectionsUrls({
                      address: property.address,
                      city: property.city,
                      state: property.state,
                      latitude: property.latitude,
                      longitude: property.longitude,
                    }).google
                  }
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-foreground hover:text-crown hover:underline"
                >
                  <Navigation className="h-3.5 w-3.5" /> Google Maps
                </a>
                <a
                  href={
                    buildDirectionsUrls({
                      address: property.address,
                      city: property.city,
                      state: property.state,
                      latitude: property.latitude,
                      longitude: property.longitude,
                    }).apple
                  }
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-foreground hover:text-crown hover:underline"
                >
                  <Navigation className="h-3.5 w-3.5" /> Apple Maps
                </a>
                <Link
                  to="/workspace/documents"
                  className="inline-flex items-center gap-1 text-crown hover:underline"
                >
                  <FileText className="h-3.5 w-3.5" /> Draft Paperwork
                </Link>
              </div>
              {primeStatus && (
                <div className="mt-4 rounded-lg border border-border/70 bg-background/60 p-3 text-xs">
                  <p className="font-medium text-foreground">
                    {primeStatus.isPrimeEstate
                      ? "Prime Estate — Remaining Steps"
                      : "Remaining Steps"}
                  </p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">{primeStatus.reason}</p>
                  {decision && (
                    <p className="mt-1 text-muted-foreground">
                      {decision.reasons.join(" ")}{" "}
                      {decision.recheckAt ? `County recheck due: ${decision.recheckAt}` : ""}
                    </p>
                  )}
                  <ul className="mt-2 list-disc space-y-1 pl-4 text-[11px] text-muted-foreground">
                    {primeStatus.remainingSteps.map((step) => (
                      <li key={step}>{step}</li>
                    ))}
                  </ul>
                </div>
              )}
              <div className="mt-4 grid grid-cols-1 gap-2 rounded-lg border border-border/70 bg-background/60 p-3 text-xs sm:grid-cols-3">
                <div>
                  <span className="text-[11px] text-muted-foreground">County Assessed Value</span>
                  <p className="font-mono font-medium text-foreground">
                    {formatCurrency(property.assessed_value)}
                  </p>
                </div>
                <div>
                  <span className="text-[11px] text-muted-foreground">
                    Sale Price ({PRICE_STATUS_LABELS[priceStatus]})
                  </span>
                  <p className="font-mono font-medium text-crown">
                    {formatCurrency(property.asking_price ?? property.back_taxes)}
                  </p>
                </div>
                <div>
                  <span className="text-[11px] text-muted-foreground">Pennies-on-the-Dollar</span>
                  <p className="font-mono font-medium text-crown">
                    {
                      computeDiscountScore({
                        askingPrice: property.asking_price,
                        backTaxes: property.back_taxes,
                        assessedValue: property.assessed_value,
                      }).label
                    }
                  </p>
                </div>
              </div>
              {priceStatus === "unverified" && priceContact && (
                <div className="mt-3 rounded-lg border border-crown/30 bg-background/60 p-3 text-xs">
                  <p className="font-medium text-foreground">
                    Price not published online — contact {priceContact.office}
                  </p>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    {priceContact.instruction} Phone:{" "}
                    <span className="font-mono text-foreground">{priceContact.phone}</span> •{" "}
                    <a
                      href={priceContact.url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-crown hover:underline"
                    >
                      Official page
                    </a>
                  </p>
                </div>
              )}
              <div className="mt-3 grid grid-cols-1 gap-2 rounded-lg border border-border/70 bg-background/60 p-3 text-xs sm:grid-cols-3">
                <div>
                  <span className="text-[11px] text-muted-foreground">Tax Sale Date</span>
                  <p className="font-mono font-medium text-foreground">
                    {property.tax_sale_date
                      ? `${property.tax_sale_date} (${property.tax_sale_date_status})`
                      : "None / Direct Inventory"}
                  </p>
                  {daysWithCounty != null && (
                    <p className="text-[11px] text-muted-foreground">
                      {daysWithCounty} days with county
                    </p>
                  )}
                </div>
                <div>
                  <span className="text-[11px] text-muted-foreground">Redemption Status</span>
                  <p className="font-mono font-medium text-foreground">
                    {REDEMPTION_STATUS_LABELS[
                      (property.redemption_status as RedemptionStatus) ?? "unverified"
                    ] ?? property.redemption_status}
                  </p>
                  {property.redemption_status_source && (
                    <p className="text-[10px] text-muted-foreground">
                      {property.redemption_status_source}
                    </p>
                  )}
                </div>
                <div>
                  <span className="text-[11px] text-muted-foreground">Other Liens Check</span>
                  <p className="font-medium text-crown">
                    <a
                      href={countyRules.liensRegistry.url}
                      target="_blank"
                      rel="noreferrer"
                      className="hover:underline"
                    >
                      {property.other_liens_note ?? countyRules.liensRegistry.flag}
                    </a>
                  </p>
                  <p className="text-[10px] text-muted-foreground">
                    GSCCCA paid subscription required for mortgages &amp; judgments.
                  </p>
                </div>
              </div>
              {streetView?.available && streetView.dataUrl && (
                <div className="mt-4 overflow-hidden rounded-lg border border-border">
                  <img
                    src={streetView.dataUrl}
                    alt={`Google Street View of ${property.address}, ${property.city}, ${property.state}`}
                    className="h-56 w-full object-cover"
                  />
                </div>
              )}
            </div>

            {equityModel && allInEstimate && (
              <section className="rounded-xl border border-crown/30 bg-card/80 p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-[11px] uppercase tracking-wider text-muted-foreground">
                      Estimated all-in cost to get the deed ({allInEstimate.confidence})
                    </p>
                    <p className="mt-1 font-mono text-2xl font-semibold text-crown">
                      {formatCurrency(allInEstimate.estimatedAllIn)}
                    </p>
                    {allInEstimate.unconfirmedItems.length > 0 && (
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        Not yet confirmed: {allInEstimate.unconfirmedItems.join(" • ")}
                      </p>
                    )}
                  </div>
                  <div className="text-left sm:text-right">
                    <p className="text-[11px] uppercase tracking-wider text-muted-foreground">
                      Estimated Equity (Assessed − Investment)
                    </p>
                    <p className="mt-1 font-mono text-xl font-semibold text-foreground">
                      {formatCurrency(equityModel.estimatedEquity)}
                    </p>
                  </div>
                </div>

                <div className="mt-4 space-y-2">
                  {equityModel.steps.map((step, idx) => {
                    const isOpen = !!expandedSteps[step.id];
                    return (
                      <div
                        key={step.id}
                        className="rounded-lg border border-border/70 bg-background/60"
                      >
                        <button
                          type="button"
                          onClick={() => toggleStep(step.id)}
                          className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left text-xs"
                        >
                          <span className="flex items-center gap-2 font-medium text-foreground">
                            {isOpen ? (
                              <ChevronDown className="h-3.5 w-3.5 text-crown" />
                            ) : (
                              <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />
                            )}
                            Step {idx + 1}: {step.title}
                          </span>
                          <span className="font-mono text-xs text-crown">
                            {step.applicable ? formatCurrency(step.amount) : "Not applicable ($0)"}
                          </span>
                        </button>
                        {isOpen && (
                          <div className="border-t border-border/60 px-3 py-2 text-[11px] text-muted-foreground">
                            {step.estimateNote}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-background/70 px-3.5 py-2.5 text-xs">
                  <div>
                    <span className="font-semibold text-foreground">
                      Grand Total Minimum Investment (Estimate):{" "}
                    </span>
                    <span className="font-mono font-semibold text-crown">
                      {formatCurrency(equityModel.totalMinimumInvestment)}
                    </span>
                    {equityModel.hasUnverifiedSteps && (
                      <span className="ml-2 text-[11px] text-muted-foreground">
                        (Some steps unverified)
                      </span>
                    )}
                  </div>
                  {equityModel.steps.some((s) => !expandedSteps[s.id]) && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={revealNextStep}
                      className="h-7 px-2.5 text-[11px]"
                    >
                      Reveal next step
                    </Button>
                  )}
                </div>
                <p className="mt-2.5 text-[11px] text-muted-foreground">{LEGAL_DISCLAIMER}</p>
              </section>
            )}

            <section className="rounded-xl border border-border bg-card/80 p-5">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <Calculator className="h-4 w-4 text-crown" />
                Acquisition Cost Calculator &amp; Manual Price Override
              </h2>
              <p className="mt-1 text-[11px] text-muted-foreground">
                Enter an asking price and closing costs you received by phone or email. Saving marks
                the price as Owner-entered and recalculates Minimum Investment and Estimated Equity.
              </p>
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="space-y-1 text-xs">
                  <span className="text-muted-foreground">Fixed Purchase Price ($)</span>
                  <Input
                    type="number"
                    min="0"
                    value={asking !== "" ? asking : String(property.asking_price ?? 0)}
                    onChange={(e) => setAsking(e.target.value)}
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="text-muted-foreground">Estimated Rehab ($)</span>
                  <Input
                    type="number"
                    min="0"
                    value={rehab !== "" ? rehab : String(property.estimated_rehab ?? 0)}
                    onChange={(e) => setRehab(e.target.value)}
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="text-muted-foreground">Back Taxes / FiFa Payoff ($)</span>
                  <Input
                    type="number"
                    min="0"
                    value={taxes !== "" ? taxes : String(property.back_taxes ?? 0)}
                    onChange={(e) => setTaxes(e.target.value)}
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="text-muted-foreground">
                    Additional Delinquent Tax Years / FiFas ($)
                  </span>
                  <Input
                    type="number"
                    min="0"
                    value={
                      extraLiens !== "" ? extraLiens : String(property.additional_tax_liens ?? 0)
                    }
                    onChange={(e) => setExtraLiens(e.target.value)}
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="text-muted-foreground">Closing &amp; Title Costs ($)</span>
                  <Input
                    type="number"
                    min="0"
                    value={closing !== "" ? closing : String(property.closing_costs ?? 0)}
                    onChange={(e) => setClosing(e.target.value)}
                  />
                </label>
                <label className="space-y-1 text-xs sm:col-span-2">
                  <span className="text-muted-foreground">
                    Optional Quiet Title / Title-Clearing Estimate ($) — leave blank if unverified
                  </span>
                  <Input
                    type="number"
                    min="0"
                    placeholder="Unverified"
                    value={titleClear}
                    onChange={(e) => setTitleClear(e.target.value)}
                  />
                </label>
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-background/70 p-3.5">
                <div>
                  <p className="text-[11px] uppercase tracking-wider text-muted-foreground">
                    Total All-In Acquisition Cost
                  </p>
                  <p className="font-mono text-lg font-semibold text-crown">
                    {calc.valid ? formatCurrency(calc.totalAllIn) : calc.error}
                  </p>
                </div>
                <Button type="button" onClick={() => void saveCosts()} disabled={!calc.valid}>
                  Save Cost Model
                </Button>
              </div>
            </section>
          </>
        )}
      </div>
    </WorkspaceShell>
  );
}
