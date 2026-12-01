import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { READINESS_BUCKETS, formatCurrency } from "@/lib/dekalb";

export const Route = createFileRoute("/workspace/reports")({
  head: () => ({
    meta: [
      { title: "Reports — Royalty Estates" },
      { name: "description", content: "Portfolio readiness summary for DeKalb County residential parcels." },
      { property: "og:title", content: "Reports — Royalty Estates" },
      { property: "og:description", content: "Portfolio readiness summary for DeKalb County residential parcels." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ReportsPage,
});

function ReportsPage() {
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

  const totalAsking = properties.reduce((acc, p) => acc + Number(p.asking_price ?? 0), 0);

  return (
    <WorkspaceShell>
      <div className="mx-auto w-full max-w-4xl space-y-6 px-4 py-6 sm:px-6">
        <h1 className="font-display text-xl font-semibold text-foreground">Acquisition Reports</h1>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-border bg-card/80 p-4">
            <p className="text-[11px] uppercase text-muted-foreground">Tracked Parcels</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-foreground">{properties.length}</p>
          </div>
          <div className="rounded-xl border border-border bg-card/80 p-4">
            <p className="text-[11px] uppercase text-muted-foreground">Ready Now</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-crown">
              {properties.filter((p) => p.readiness_bucket === "ready_now").length}
            </p>
          </div>
          <div className="rounded-xl border border-border bg-card/80 p-4">
            <p className="text-[11px] uppercase text-muted-foreground">Total Asking Basis</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-foreground">{formatCurrency(totalAsking)}</p>
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card/75 p-4 text-xs">
          <p className="font-semibold text-foreground">Breakdown by Readiness Bucket</p>
          <div className="mt-3 space-y-2">
            {READINESS_BUCKETS.map((b) => (
              <div key={b.value} className="flex items-center justify-between border-b border-border/40 pb-1.5">
                <span className="text-muted-foreground">{b.label}</span>
                <span className="font-mono text-foreground">
                  {properties.filter((p) => p.readiness_bucket === b.value).length}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </WorkspaceShell>
  );
}