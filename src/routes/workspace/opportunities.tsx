import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { READINESS_BUCKETS, formatCurrency } from "@/lib/dekalb";

export const Route = createFileRoute("/workspace/opportunities")({
  head: () => ({
    meta: [
      { title: "Acquisition Opportunities — Royalty Estates" },
      { name: "description", content: "DeKalb County residential acquisition pipeline grouped by readiness window." },
      { property: "og:title", content: "Acquisition Opportunities — Royalty Estates" },
      { property: "og:description", content: "DeKalb County residential acquisition pipeline grouped by readiness window." },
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

  return (
    <WorkspaceShell>
      <div className="mx-auto w-full max-w-5xl space-y-6 px-4 py-6 sm:px-6">
        <div>
          <h1 className="font-display text-xl font-semibold text-foreground">Acquisition Opportunities</h1>
          <p className="mt-1 text-xs text-muted-foreground">
            Direct fixed-price residential houses segmented by readiness window.
          </p>
        </div>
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
                    <p className="text-[11px] text-muted-foreground">Empty — no verified parcels yet.</p>
                  ) : (
                    items.map((p) => (
                      <Link
                        key={p.id}
                        to="/workspace/properties/$propertyId"
                        params={{ propertyId: p.id }}
                        className="flex items-center justify-between rounded-lg border border-border/60 bg-background/60 px-3 py-2 text-xs hover:border-crown/50"
                      >
                        <span className="truncate text-foreground">{p.address}</span>
                        <span className="font-mono text-crown">{formatCurrency(p.asking_price)}</span>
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