import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ExternalLink, AlertTriangle, PlusCircle, Globe, RefreshCw } from "lucide-react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import {
  DEKALB_DIRECTORY,
  READINESS_BUCKETS,
  SOURCE_BLOCKERS,
  TITLE_INSTRUMENTS,
  normalizeParcelId,
  formatTimestamp,
  type ReadinessBucket,
  type TitleInstrument,
} from "@/lib/dekalb";
import { probePublicRecordUrl } from "@/lib/stacy.functions";
import { refreshCountyData } from "@/lib/dekalb-sync.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";

export const Route = createFileRoute("/workspace/property-search")({
  head: () => ({
    meta: [
      { title: "Property Search & County Directory — Royalty Estates" },
      {
        name: "description",
        content:
          "DeKalb County, GA fixed-price residential parcel intake, deduplication, and official county directory.",
      },
      { property: "og:title", content: "Property Search & County Directory — Royalty Estates" },
      {
        property: "og:description",
        content:
          "DeKalb County, GA fixed-price residential parcel intake, deduplication, and official county directory.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: PropertySearchPage,
});

function PropertySearchPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [parcelId, setParcelId] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("Decatur");
  const [askingPrice, setAskingPrice] = useState("");
  const [readiness, setReadiness] = useState<ReadinessBucket>("unverified");
  const [instrument, setInstrument] = useState<TitleInstrument>("unverified");
  const [sourceUrl, setSourceUrl] = useState("");
  const [saving, setSaving] = useState(false);

  const [probeUrl, setProbeUrl] = useState("https://dekalbtax.org/");
  const [probing, setProbing] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const runRefresh = useServerFn(refreshCountyData);
  const [probeResult, setProbeResult] = useState<{
    ok: boolean;
    url: string;
    retrievedAt: string;
    blocker: string | null;
    excerpt: string;
  } | null>(null);

  async function handleRefreshCountyData() {
    if (!user) {
      toast.error("Sign in as the owner to refresh DeKalb County public data.");
      return;
    }
    setRefreshing(true);
    try {
      const res = await runRefresh();
      toast.success(
        `County data refreshed: ${res.importedCount} new, ${res.updatedCount} updated.`,
      );
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["properties"] }),
        queryClient.invalidateQueries({ queryKey: ["county-sync-latest"] }),
      ]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to refresh county data.");
    } finally {
      setRefreshing(false);
    }
  }

  async function handleAddParcel(e: React.FormEvent) {
    e.preventDefault();
    if (!user) {
      toast.error("Sign in as the owner to save parcels.");
      return;
    }
    const norm = normalizeParcelId(parcelId);
    if (!norm || !address.trim()) {
      toast.error("Parcel ID and residential street address are required.");
      return;
    }
    const parsedPrice = askingPrice.trim() ? Number(askingPrice) : null;
    if (parsedPrice !== null && (!Number.isFinite(parsedPrice) || parsedPrice < 0)) {
      toast.error("Asking price must be a non-negative number.");
      return;
    }
    setSaving(true);
    try {
      const nowIso = new Date().toISOString();
      const hasPrice = parsedPrice !== null && parsedPrice > 0;
      const { error } = await supabase.from("properties").insert({
        user_id: user.id,
        county: "DeKalb County, GA",
        parcel_id: parcelId.trim(),
        normalized_parcel_id: norm,
        address: address.trim(),
        city: city.trim() || "Decatur",
        state: "GA",
        property_type: "Single-Family Residential",
        acquisition_mode: "Fixed-Price Direct Purchase",
        readiness_bucket: readiness,
        title_instrument: instrument,
        asking_price: hasPrice ? parsedPrice : null,
        price_status: hasPrice ? "owner_entered" : "unverified",
        price_source: hasPrice ? "Owner-entered" : null,
        price_retrieved_at: hasPrice ? nowIso : null,
        source_name: sourceUrl.trim() ? "Manual County Record" : "Manual Owner Entry",
        source_url: sourceUrl.trim() || null,
        retrieved_at: sourceUrl.trim() ? nowIso : null,
      });
      if (error) {
        if (error.code === "23505") {
          toast.error(`Duplicate parcel detected (${parcelId.trim()}). Already in your index.`);
        } else {
          throw error;
        }
        return;
      }
      toast.success("Residential parcel added to Prime Property Index");
      setParcelId("");
      setAddress("");
      setAskingPrice("");
      setSourceUrl("");
      await queryClient.invalidateQueries({ queryKey: ["properties"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save parcel.");
    } finally {
      setSaving(false);
    }
  }

  async function handleProbeUrl(e: React.FormEvent) {
    e.preventDefault();
    if (!user) {
      toast.error("Sign in to run server-side public-record checks.");
      return;
    }
    setProbing(true);
    try {
      const res = await probePublicRecordUrl({ data: { url: probeUrl } });
      setProbeResult(res);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Probe failed.");
    } finally {
      setProbing(false);
    }
  }

  return (
    <WorkspaceShell>
      <div className="mx-auto w-full max-w-5xl space-y-8 px-4 py-6 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-xl font-semibold tracking-wide text-foreground">
              DeKalb County Property Search &amp; Intake
            </h1>
            <p className="mt-1 text-xs text-muted-foreground">
              Direct fixed-price residential houses only (no auction bidding, no vacant land).
              Parcel IDs are deduplicated automatically.
            </p>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={refreshing || !user}
            onClick={() => void handleRefreshCountyData()}
            className="gap-1.5 text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
            {refreshing ? "Refreshing..." : "Refresh county data"}
          </Button>
        </div>

        <section className="rounded-xl border border-border bg-card/80 p-4">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <PlusCircle className="h-4 w-4 text-crown" />
            Add Verified or Unverified Residential Parcel
          </h2>
          <form onSubmit={handleAddParcel} className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Input
              placeholder="Parcel ID (e.g. 15 178 02 014)"
              value={parcelId}
              onChange={(e) => setParcelId(e.target.value)}
              required
            />
            <Input
              placeholder="Residential street address"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              required
            />
            <Input
              placeholder="City (e.g. Decatur)"
              value={city}
              onChange={(e) => setCity(e.target.value)}
            />
            <Input
              type="number"
              min="0"
              placeholder="Fixed asking price ($)"
              value={askingPrice}
              onChange={(e) => setAskingPrice(e.target.value)}
            />
            <select
              aria-label="Readiness bucket"
              value={readiness}
              onChange={(e) => setReadiness(e.target.value as ReadinessBucket)}
              className="rounded-md border border-input bg-background px-3 py-2 text-xs text-foreground"
            >
              {READINESS_BUCKETS.map((b) => (
                <option key={b.value} value={b.value}>
                  {b.label}
                </option>
              ))}
            </select>
            <select
              aria-label="Title instrument"
              value={instrument}
              onChange={(e) => setInstrument(e.target.value as TitleInstrument)}
              className="rounded-md border border-input bg-background px-3 py-2 text-xs text-foreground"
            >
              {TITLE_INSTRUMENTS.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
            <Input
              placeholder="Official source URL (optional)"
              value={sourceUrl}
              onChange={(e) => setSourceUrl(e.target.value)}
              className="sm:col-span-2"
            />
            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : "Save Parcel"}
            </Button>
          </form>
        </section>

        <section className="rounded-xl border border-border bg-card/80 p-4">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Globe className="h-4 w-4 text-crown" />
            Live Public-Record URL Check
          </h2>
          <form onSubmit={handleProbeUrl} className="mt-3 flex flex-col gap-2 sm:flex-row">
            <Input
              value={probeUrl}
              onChange={(e) => setProbeUrl(e.target.value)}
              placeholder="https://dekalbtax.org/..."
              className="flex-1"
            />
            <Button type="submit" variant="secondary" disabled={probing}>
              {probing ? "Checking..." : "Check Source"}
            </Button>
          </form>
          {probeResult && (
            <div className="mt-3 rounded-lg border border-border bg-background/70 p-3 text-xs">
              <p className="font-mono text-[11px] text-muted-foreground">
                Retrieved: {formatTimestamp(probeResult.retrievedAt)} • {probeResult.url}
              </p>
              {probeResult.blocker ? (
                <p className="mt-1.5 text-destructive">{probeResult.blocker}</p>
              ) : (
                <p className="mt-1.5 line-clamp-4 text-foreground">{probeResult.excerpt}</p>
              )}
            </div>
          )}
        </section>

        <section className="space-y-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <AlertTriangle className="h-4 w-4 text-crown" />
            Explicit Source &amp; Credential Blockers
          </h2>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {SOURCE_BLOCKERS.map((b) => (
              <div key={b.source} className="rounded-xl border border-border bg-card/60 p-3.5">
                <p className="text-xs font-semibold text-foreground">{b.source}</p>
                <p className="mt-1 text-[11px] font-medium text-crown">{b.status}</p>
                <p className="mt-1 text-[11px] text-muted-foreground">{b.reason}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-foreground">
              DeKalb County, GA Official Directory
            </h2>
            <Link to="/workspace/prime-index" className="text-xs text-crown hover:underline">
              View Prime Property Index
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {DEKALB_DIRECTORY.map((d) => (
              <div key={d.office} className="rounded-xl border border-border bg-card/70 p-4">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-xs font-semibold text-foreground">{d.office}</h3>
                  <a
                    href={d.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex shrink-0 items-center gap-1 text-[11px] text-crown hover:underline"
                  >
                    Portal <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
                <p className="mt-1 text-[11px] text-muted-foreground">{d.purpose}</p>
                <p className="mt-2 font-mono text-[11px] text-foreground">
                  {d.phone} • {d.address}
                </p>
                <p className="mt-1.5 text-[11px] text-muted-foreground">Next step: {d.nextStep}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </WorkspaceShell>
  );
}
