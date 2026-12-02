import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { PRICE_STATUS_LABELS, formatCurrency, resolvePriceStatus } from "@/lib/dekalb";

export const Route = createFileRoute("/workspace/saved")({
  head: () => ({
    meta: [
      { title: "Saved Properties — Royalty Estates" },
      { name: "description", content: "Owner-bookmarked DeKalb County residential properties." },
      { property: "og:title", content: "Saved Properties — Royalty Estates" },
      {
        property: "og:description",
        content: "Owner-bookmarked DeKalb County residential properties.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: SavedPropertiesPage,
});

function SavedPropertiesPage() {
  const { user } = useAuth();
  const { data: saved = [] } = useQuery({
    queryKey: ["properties", "saved", user?.id],
    enabled: !!user?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("properties")
        .select("*")
        .eq("is_saved", true)
        .order("updated_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  return (
    <WorkspaceShell>
      <div className="mx-auto w-full max-w-4xl space-y-5 px-4 py-6 sm:px-6">
        <h1 className="font-display text-xl font-semibold text-foreground">Saved Properties</h1>
        {!user ? (
          <p className="text-xs text-muted-foreground">
            Sign in to view saved DeKalb County properties.
          </p>
        ) : saved.length === 0 ? (
          <div className="rounded-xl border border-border bg-card/70 p-6 text-xs text-muted-foreground">
            No saved properties yet. Bookmark parcels from the{" "}
            <Link to="/workspace/prime-index" className="text-crown hover:underline">
              Prime Property Index
            </Link>
            .
          </div>
        ) : (
          <div className="space-y-3">
            {saved.map((p) => (
              <Link
                key={p.id}
                to="/workspace/properties/$propertyId"
                params={{ propertyId: p.id }}
                className="flex items-center justify-between rounded-xl border border-border bg-card/80 p-4 hover:border-crown/50"
              >
                <div>
                  <p className="text-sm font-semibold text-foreground">{p.address}</p>
                  <p className="font-mono text-[11px] text-muted-foreground">
                    Parcel {p.parcel_id}
                  </p>
                </div>
                <div className="text-right">
                  <span className="font-mono text-xs text-crown">
                    {formatCurrency(p.asking_price ?? p.back_taxes)}
                  </span>
                  <p className="text-[10px] text-muted-foreground">
                    {
                      PRICE_STATUS_LABELS[
                        resolvePriceStatus({
                          priceStatus: p.price_status,
                          askingPrice: p.asking_price,
                          backTaxes: p.back_taxes,
                        })
                      ]
                    }
                  </p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </WorkspaceShell>
  );
}
