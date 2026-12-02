import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Clock } from "lucide-react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import {
  PRICE_STATUS_LABELS,
  READINESS_BUCKETS,
  formatCurrency,
  getDaysUntilDeadline,
  getRedemptionAlertWindow,
  resolvePriceStatus,
  type RedemptionAlertWindow,
} from "@/lib/dekalb";

export const Route = createFileRoute("/workspace/opportunities")({
  head: () => ({
    meta: [
      { title: "Acquisition Opportunities — Royalty Estates" },
      {
        name: "description",
        content: "DeKalb County residential acquisition pipeline grouped by readiness window.",
      },
      { property: "og:title", content: "Acquisition Opportunities — Royalty Estates" },
      {
        property: "og:description",
        content: "DeKalb County residential acquisition pipeline grouped by readiness window.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: OpportunitiesPage,
});

function OpportunitiesPage() {
  const { user } = useAuth();
  const { data: properties = [] } = useQuery({
    queryKey: ["properties", user?.id],
    enabled: !!user?.id,
    queryFn: async () => {
      const { data, error } = await supabase.from("properties").select("*");
      if (error) throw error;
      return data ?? [];
    },
  });

  const alertGroups: Array<{ key: Exclude<RedemptionAlertWindow, null>; label: string }> = [
    { key: "30d", label: "Within 30 Days" },
    { key: "60d", label: "31–60 Days" },
    { key: "90d", label: "61–90 Days" },
    { key: "expired", label: "Redemption Ended" },
  ];

  return (
    <WorkspaceShell>
      <div className="mx-auto w-full max-w-5xl space-y-6 px-4 py-6 sm:px-6">
        <div>
          <h1 className="font-display text-xl font-semibold text-foreground">
            Acquisition Opportunities
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            Direct fixed-price residential houses segmented by readiness window.
          </p>
        </div>

        <section className="rounded-xl border border-crown/30 bg-card/80 p-4">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Clock className="h-4 w-4 text-crown" />
            Redemption Deadline Alerts (30 / 60 / 90 Days)
          </h2>
          <p className="mt-1 text-[11px] text-muted-foreground">
            Georgia O.C.G.A. § 48-4-40 12-month statutory redemption windows computed from official
            tax-sale dates.
          </p>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {alertGroups.map((group) => {
              const matching = properties.filter(
                (p) => getRedemptionAlertWindow(p.redemption_deadline) === group.key,
              );
              return (
                <div
                  key={group.key}
                  className="rounded-lg border border-border/70 bg-background/60 p-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-foreground">{group.label}</span>
                    <span className="font-mono text-xs text-crown">{matching.length}</span>
                  </div>
                  <div className="mt-2 space-y-1.5">
                    {matching.length === 0 ? (
                      <p className="text-[11px] text-muted-foreground">None</p>
                    ) : (
                      matching.slice(0, 5).map((p) => (
                        <Link
                          key={p.id}
                          to="/workspace/properties/$propertyId"
                          params={{ propertyId: p.id }}
                          className="block rounded border border-border/50 px-2 py-1 text-[11px] hover:border-crown/50"
                        >
                          <p className="truncate font-medium text-foreground">{p.address}</p>
                          <p className="font-mono text-[10px] text-muted-foreground">
                            {p.redemption_deadline} ({getDaysUntilDeadline(p.redemption_deadline)}d)
                          </p>
                        </Link>
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {READINESS_BUCKETS.map((b) => {
            const items = properties.filter((p) => p.readiness_bucket === b.value);
            return (
              <div key={b.value} className="rounded-xl border border-border bg-card/75 p-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-foreground">{b.label}</h2>
                  <span className="font-mono text-xs text-crown">{items.length}</span>
                </div>
                <p className="mt-1 text-[11px] text-muted-foreground">{b.description}</p>
                <div className="mt-3 space-y-2">
                  {items.length === 0 ? (
                    <p className="text-[11px] text-muted-foreground">
                      Empty — no verified parcels yet.
                    </p>
                  ) : (
                    items.map((p) => (
                      <Link
                        key={p.id}
                        to="/workspace/properties/$propertyId"
                        params={{ propertyId: p.id }}
                        className="flex items-center justify-between rounded-lg border border-border/60 bg-background/60 px-3 py-2 text-xs hover:border-crown/50"
                      >
                        <span className="truncate text-foreground">{p.address}</span>
                        <span className="shrink-0 font-mono text-crown">
                          {formatCurrency(p.asking_price ?? p.back_taxes)}{" "}
                          <span className="font-sans text-[10px] text-muted-foreground">
                            (
                            {
                              PRICE_STATUS_LABELS[
                                resolvePriceStatus({
                                  priceStatus: p.price_status,
                                  askingPrice: p.asking_price,
                                  backTaxes: p.back_taxes,
                                })
                              ]
                            }
                            )
                          </span>
                        </span>
                      </Link>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </WorkspaceShell>
  );
}
