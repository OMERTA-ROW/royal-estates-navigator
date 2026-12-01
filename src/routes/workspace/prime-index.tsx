import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bookmark, ExternalLink, ArrowRight } from "lucide-react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import {
  READINESS_BUCKETS,
  TITLE_INSTRUMENTS,
  formatCurrency,
  formatTimestamp,
  type ReadinessBucket,
} from "@/lib/dekalb";
import { toast } from "sonner";

export const Route = createFileRoute("/workspace/prime-index")({
  head: () => ({
    meta: [
      { title: "Prime Property Index — Royalty Estates" },
      { name: "description", content: "DeKalb County residential properties grouped by readiness window and title instrument." },
      { property: "og:title", content: "Prime Property Index — Royalty Estates" },
      { property: "og:description", content: "DeKalb County residential properties grouped by readiness window and title instrument." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: PrimeIndexPage,
});

function PrimeIndexPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [bucket, setBucket] = useState<ReadinessBucket | "all">("all");

  const { data: properties = [], isLoading } = useQuery({
    queryKey: ["properties", user?.id],
    enabled: !!user?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("properties")
        .select("*")
        .order("updated_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  async function toggleSaved(id: string, current: boolean) {
    const { error } = await supabase.from("properties").update({ is_saved: !current }).eq("id", id);
    if (error) {
      toast.error(error.message);
      return;
    }
    await queryClient.invalidateQueries({ queryKey: ["properties"] });
  }

  const filtered =
    bucket === "all" ? properties : properties.filter((p) => p.readiness_bucket === bucket);

  return (
    <WorkspaceShell>
      <div className="mx-auto w-full max-w-5xl space-y-6 px-4 py-6 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-xl font-semibold tracking-wide text-foreground">
              Prime Property Index
            </h1>
            <p className="mt-1 text-xs text-muted-foreground">
              DeKalb County, GA fixed-price residential houses only. Zero fabricated listings.
            </p>
          </div>
          <Link
            to="/workspace/property-search"
            className="rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground"
          >
            Add Parcel
          </Link>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setBucket("all")}
            className={`rounded-md border px-3 py-1.5 text-xs ${
              bucket === "all"
                ? "border-crown bg-accent text-accent-foreground"
                : "border-border bg-card text-muted-foreground hover:text-foreground"
            }`}
          >
            All ({properties.length})
          </button>
          {READINESS_BUCKETS.map((b) => {
            const count = properties.filter((p) => p.readiness_bucket === b.value).length;
            return (
              <button
                key={b.value}
                type="button"
                onClick={() => setBucket(b.value)}
                className={`rounded-md border px-3 py-1.5 text-xs ${
                  bucket === b.value
                    ? "border-crown bg-accent text-accent-foreground"
                    : "border-border bg-card text-muted-foreground hover:text-foreground"
                }`}
              >
                {b.label} ({count})
              </button>
            );
          })}
        </div>

        {!user ? (
          <div className="rounded-xl border border-border bg-card/70 p-6 text-center text-xs text-muted-foreground">
            <p>Sign in as the owner to view and manage your DeKalb County Prime Property Index.</p>
            <Link to="/auth" className="mt-3 inline-block text-crown hover:underline">
              Owner Sign In
            </Link>
          </div>
        ) : isLoading ? (
          <p className="text-xs text-muted-foreground">Loading properties...</p>
        ) : filtered.length === 0 ? (
          <div className="rounded-xl border border-border bg-card/70 p-6 text-center text-xs text-muted-foreground">
            <p className="font-medium text-foreground">No verified DeKalb County properties in this bucket yet.</p>
            <p className="mt-1">
              Royalty Estates never fabricates listings or prices. Add a parcel from DeKalb County public records or import a PDF in Documents.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {filtered.map((p) => {
              const bucketInfo = READINESS_BUCKETS.find((b) => b.value === p.readiness_bucket);
              const titleInfo = TITLE_INSTRUMENTS.find((t) => t.value === p.title_instrument);
              return (
                <div key={p.id} className="rounded-xl border border-border bg-card/80 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-foreground">{p.address}</p>
                      <p className="font-mono text-[11px] text-muted-foreground">
                        Parcel {p.parcel_id} • {p.city}, {p.state}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void toggleSaved(p.id, p.is_saved)}
                      aria-label={p.is_saved ? "Remove from saved" : "Save property"}
                      className="rounded p-1 text-muted-foreground hover:text-crown"
                    >
                      <Bookmark className={`h-4 w-4 ${p.is_saved ? "fill-crown text-crown" : ""}`} />
                    </button>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2 text-[11px]">
                    <span className="rounded bg-accent px-2 py-0.5 text-accent-foreground">
                      {bucketInfo?.label ?? p.readiness_bucket}
                    </span>
                    <span className="rounded border border-border px-2 py-0.5 text-foreground">
                      {titleInfo?.label ?? p.title_instrument}
                    </span>
                    <span className="font-mono text-crown">{formatCurrency(p.asking_price)}</span>
                  </div>
                  <div className="mt-3 flex items-center justify-between border-t border-border/60 pt-2.5 text-[11px] text-muted-foreground">
                    <span>Retrieved: {formatTimestamp(p.retrieved_at)}</span>
                    <div className="flex items-center gap-3">
                      {p.source_url && (
                        <a href={p.source_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-foreground">
                          Source <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                      <Link
                        to="/workspace/properties/$propertyId"
                        params={{ propertyId: p.id }}
                        className="inline-flex items-center gap-1 font-medium text-crown hover:underline"
                      >
                        Detail <ArrowRight className="h-3 w-3" />
                      </Link>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </WorkspaceShell>
  );
}