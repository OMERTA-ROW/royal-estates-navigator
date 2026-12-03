import { Suspense, lazy, useEffect, useState } from "react";
import { ClientOnly, createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  Bookmark,
  ExternalLink,
  ArrowRight,
  RefreshCw,
  Clock,
  Crown,
  Download,
  MapPin,
  Navigation,
  Search,
} from "lucide-react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { CountyPostSalePreview } from "@/components/CountyPostSalePreview";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import {
  PRICE_STATUS_LABELS,
  READINESS_BUCKETS,
  REDEMPTION_STATUS_LABELS,
  TITLE_INSTRUMENTS,
  buildDirectionsUrls,
  buildGoogleListingSearchUrl,
  buildPropertiesCsv,
  computeAllInDeedEstimate,
  computeDiscountScore,
  downloadBlob,
  evaluatePrimeEstate,
  formatCurrency,
  formatTimestamp,
  getDaysUntilDeadline,
  getDaysWithCounty,
  getRedemptionAlertWindow,
  haversineMiles,
  isQualifyingPrimeEstate,
  rankPropertiesByDiscount,
  resolvePriceStatus,
  type ReadinessBucket,
  type RedemptionStatus,
} from "@/lib/dekalb";
import { getCountyRules } from "@/lib/county-rules";
import { getTrackedDeadline } from "@/lib/county-post-sale";
import { getLatestCountySync, refreshCountyData } from "@/lib/dekalb-sync.functions";
import { geocodeMissingProperties } from "@/lib/dekalb-geo.functions";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

const PropertyMap = lazy(() => import("@/components/PropertyMap"));

export const Route = createFileRoute("/workspace/prime-index")({
  head: () => ({
    meta: [
      { title: "Prime Property Index — Royalty Estates" },
      {
        name: "description",
        content:
          "DeKalb County residential properties grouped by readiness window and title instrument.",
      },
      { property: "og:title", content: "Prime Property Index — Royalty Estates" },
      {
        property: "og:description",
        content:
          "DeKalb County residential properties grouped by readiness window and title instrument.",
      },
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
  const [refreshing, setRefreshing] = useState(false);
  const [geocoding, setGeocoding] = useState(false);
  const [showMap, setShowMap] = useState(true);
  const [showAllCountyRecords, setShowAllCountyRecords] = useState(false);
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [now, setNow] = useState(() => new Date());
  const runRefresh = useServerFn(refreshCountyData);
  const fetchLatestSync = useServerFn(getLatestCountySync);
  const runGeocode = useServerFn(geocodeMissingProperties);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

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

  const { data: latestSync } = useQuery({
    queryKey: ["county-sync-latest", user?.id],
    enabled: !!user?.id,
    queryFn: () => fetchLatestSync(),
  });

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

  async function handleGeocodePins() {
    if (!user) return;
    setGeocoding(true);
    try {
      const res = await runGeocode();
      if (res.checked === 0) {
        toast.info("All current addresses have already been checked for map pins.");
      } else {
        toast.success(`Mapped ${res.geocodedCount} address(es) via US Census Geocoder.`);
        await queryClient.invalidateQueries({ queryKey: ["properties"] });
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to geocode addresses.");
    } finally {
      setGeocoding(false);
    }
  }

  function handleUseMyLocation() {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      toast.error("Browser location is not available on this device.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        toast.success("Showing distances from your current location.");
      },
      () => {
        toast.error("Location permission was denied.");
      },
      { enableHighAccuracy: false, timeout: 10_000 },
    );
  }

  async function toggleSaved(id: string, current: boolean) {
    const { error } = await supabase.from("properties").update({ is_saved: !current }).eq("id", id);
    if (error) {
      toast.error(error.message);
      return;
    }
    await queryClient.invalidateQueries({ queryKey: ["properties"] });
  }

  const qualifyingOnly = properties.filter((p) => isQualifyingPrimeEstate(p, now).qualifies);
  const visiblePool = showAllCountyRecords ? properties : qualifyingOnly;
  const ranked = rankPropertiesByDiscount(visiblePool);
  const filtered = bucket === "all" ? ranked : ranked.filter((p) => p.readiness_bucket === bucket);
  const countyRules = getCountyRules("DeKalb County, GA");

  function handleDownloadCsv() {
    if (filtered.length === 0) {
      toast.info("No properties in the current view to export.");
      return;
    }
    const csv = buildPropertiesCsv(filtered);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    downloadBlob(blob, `royalty-estates-dekalb-${bucket}.csv`);
  }

  const redemptionAlerts = properties
    .map((p) => ({
      property: p,
      window: getRedemptionAlertWindow(p.redemption_deadline),
      days: getDaysUntilDeadline(p.redemption_deadline),
    }))
    .filter((x) => x.window !== null)
    .sort((a, b) => (a.days ?? 9999) - (b.days ?? 9999));
  const trackedDeadlines = properties
    .map((property) => ({ property, days: getTrackedDeadline(property, now) }))
    .filter(
      (entry): entry is { property: (typeof properties)[number]; days: number } =>
        entry.days !== null,
    )
    .sort((a, b) => a.days - b.days);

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
              {latestSync?.completed_at
                ? ` • Last sync: ${formatTimestamp(latestSync.completed_at)}`
                : ""}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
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
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={filtered.length === 0}
              onClick={handleDownloadCsv}
              className="gap-1.5 text-xs"
            >
              <Download className="h-3.5 w-3.5" />
              Download list
            </Button>
            <Link
              to="/workspace/property-search"
              className="rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground"
            >
              Add Parcel
            </Link>
          </div>
        </div>

        {user && <CountyPostSalePreview />}

        {user && trackedDeadlines.length > 0 && (
          <section className="rounded-xl border border-crown/30 bg-card/80 p-4">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <Clock className="h-4 w-4 text-crown" /> Qualifying tracked parcels within one year
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Countdown dates are estimates; confirm redemption status with the county.
            </p>
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {trackedDeadlines.map(({ property, days }) => (
                <Link
                  key={property.id}
                  to="/workspace/properties/$propertyId"
                  params={{ propertyId: property.id }}
                  className="rounded-lg border border-border/70 bg-background/60 px-3 py-2 text-xs hover:border-crown/50"
                >
                  <span className="font-medium text-foreground">{property.address}</span>{" "}
                  <span className="text-muted-foreground">
                    · {property.parcel_id} · estimated deadline {property.redemption_deadline} ·{" "}
                    {days} {days === 1 ? "day" : "days"} remaining
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}

        {user && redemptionAlerts.length > 0 && (
          <section className="rounded-xl border border-crown/30 bg-card/80 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <Clock className="h-4 w-4 text-crown" />
                Redemption Deadline Alerts (30 / 60 / 90 Days)
              </h2>
              <span className="font-mono text-[11px] text-crown">
                {redemptionAlerts.length} parcel{redemptionAlerts.length === 1 ? "" : "s"}
              </span>
            </div>
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {redemptionAlerts.slice(0, 8).map(({ property, window, days }) => (
                <Link
                  key={property.id}
                  to="/workspace/properties/$propertyId"
                  params={{ propertyId: property.id }}
                  className="flex items-center justify-between gap-2 rounded-lg border border-border/70 bg-background/60 px-3 py-2 text-xs hover:border-crown/50"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-foreground">{property.address}</p>
                    <p className="font-mono text-[11px] text-muted-foreground">
                      {property.parcel_id} • Due {property.redemption_deadline}
                    </p>
                  </div>
                  <span className="shrink-0 rounded bg-accent px-2 py-0.5 font-mono text-[11px] text-accent-foreground">
                    {window === "expired" ? "Ended" : `${days}d (${window})`}
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}

        {user && filtered.length > 0 && (
          <section className="space-y-2.5 rounded-xl border border-border bg-card/80 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <MapPin className="h-4 w-4 text-crown" />
                DeKalb Property Map (OpenStreetMap)
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleUseMyLocation}
                  className="h-7 gap-1 px-2.5 text-[11px]"
                >
                  <Navigation className="h-3 w-3" />
                  {userLocation ? "Location active" : "Use my location"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={geocoding}
                  onClick={() => void handleGeocodePins()}
                  className="h-7 px-2.5 text-[11px]"
                >
                  {geocoding ? "Geocoding..." : "Geocode pins"}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowMap((v) => !v)}
                  className="h-7 px-2 text-[11px]"
                >
                  {showMap ? "Hide map" : "Show map"}
                </Button>
              </div>
            </div>
            {showMap && (
              <ClientOnly
                fallback={
                  <div className="flex h-[340px] items-center justify-center rounded-xl border border-border bg-background/50 text-xs text-muted-foreground">
                    Loading map...
                  </div>
                }
              >
                <Suspense
                  fallback={
                    <div className="flex h-[340px] items-center justify-center rounded-xl border border-border bg-background/50 text-xs text-muted-foreground">
                      Loading map...
                    </div>
                  }
                >
                  <PropertyMap properties={filtered} userLocation={userLocation} />
                </Suspense>
              </ClientOnly>
            )}
          </section>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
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
              {showAllCountyRecords ? "All County Records" : "Qualifying Prime Estates"} (
              {visiblePool.length})
            </button>
            {READINESS_BUCKETS.map((b) => {
              const count = visiblePool.filter((p) => p.readiness_bucket === b.value).length;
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
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={showAllCountyRecords}
              onChange={(e) => setShowAllCountyRecords(e.target.checked)}
              className="h-3.5 w-3.5 accent-crown"
            />
            Show all county records ({properties.length})
          </label>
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
            <p className="font-medium text-foreground">
              No verified DeKalb County properties in this bucket yet.
            </p>
            <p className="mt-1">
              Royalty Estates never fabricates listings or prices. Add a parcel from DeKalb County
              public records or import a PDF in Documents.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {filtered.map((p) => {
              const bucketInfo = READINESS_BUCKETS.find((b) => b.value === p.readiness_bucket);
              const titleInfo = TITLE_INSTRUMENTS.find((t) => t.value === p.title_instrument);
              const discount = computeDiscountScore({
                askingPrice: p.asking_price,
                backTaxes: p.back_taxes,
                assessedValue: p.assessed_value,
              });
              const priceStatus = resolvePriceStatus({
                priceStatus: p.price_status,
                askingPrice: p.asking_price,
                backTaxes: p.back_taxes,
              });
              const allIn = computeAllInDeedEstimate({
                askingPrice: p.asking_price,
                backTaxes: p.back_taxes,
                additionalTaxLiens: p.additional_tax_liens,
                closingCosts: p.closing_costs,
                priceStatus: p.price_status,
                titleInstrument: p.title_instrument,
              });
              const daysWithCounty = getDaysWithCounty(p.tax_sale_date);
              const rStatusLabel =
                REDEMPTION_STATUS_LABELS[
                  (p.redemption_status as RedemptionStatus) ?? "unverified"
                ] ?? p.redemption_status;
              const primeStatus = evaluatePrimeEstate(p);
              const dirs = buildDirectionsUrls({
                address: p.address,
                city: p.city,
                state: p.state,
                latitude: p.latitude,
                longitude: p.longitude,
              });
              const googleSearchUrl = buildGoogleListingSearchUrl(p.address, p.city, p.state);
              const distanceMiles =
                userLocation && p.latitude != null && p.longitude != null
                  ? haversineMiles(userLocation.lat, userLocation.lng, p.latitude, p.longitude)
                  : null;
              return (
                <div key={p.id} className="rounded-xl border border-border bg-card/80 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-foreground">{p.address}</p>
                      <p className="font-mono text-[11px] text-muted-foreground">
                        Parcel {p.parcel_id} • {p.city}, {p.state}
                        {distanceMiles != null ? ` • ${distanceMiles} mi` : ""}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void toggleSaved(p.id, p.is_saved)}
                      aria-label={p.is_saved ? "Remove from saved" : "Save property"}
                      className="rounded p-1 text-muted-foreground hover:text-crown"
                    >
                      <Bookmark
                        className={`h-4 w-4 ${p.is_saved ? "fill-crown text-crown" : ""}`}
                      />
                    </button>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2 text-[11px]">
                    {primeStatus.isPrimeEstate && (
                      <span className="inline-flex items-center gap-1 rounded border border-crown/50 bg-crown/15 px-2 py-0.5 font-semibold text-crown">
                        <Crown className="h-3 w-3" /> Prime Estate
                      </span>
                    )}
                    <span className="rounded bg-accent px-2 py-0.5 text-accent-foreground">
                      {bucketInfo?.label ?? p.readiness_bucket}
                    </span>
                    <span className="rounded border border-border px-2 py-0.5 text-foreground">
                      {titleInfo?.label ?? p.title_instrument}
                    </span>
                    <span className="rounded border border-crown/40 bg-crown/10 px-2 py-0.5 font-mono text-crown">
                      Discount: {discount.label}
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11px] text-muted-foreground">
                    <span>Asking price: {formatCurrency(p.asking_price)}</span>
                    <span>Back taxes owed: {formatCurrency(p.back_taxes)}</span>
                    <span>
                      All-in to deed: {formatCurrency(allIn.estimatedAllIn)}{" "}
                      <span className="rounded border border-border px-1.5 py-0.5 font-sans text-[10px] text-foreground">
                        {allIn.confidence} • incomplete: unconfirmed costs •{" "}
                        {PRICE_STATUS_LABELS[priceStatus]}
                      </span>
                    </span>
                    <span>Assessed: {formatCurrency(discount.assessedValue)}</span>
                    {!p.asking_price && p.back_taxes ? (
                      <span>Discount uses amount owed, not a confirmed purchase price</span>
                    ) : null}
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                    <span>Redemption: {rStatusLabel}</span>
                    {p.tax_sale_date && (
                      <span>
                        Tax sale: {p.tax_sale_date} ({p.tax_sale_date_status}
                        {daysWithCounty != null ? `, ${daysWithCounty}d with county` : ""})
                      </span>
                    )}
                    <a
                      href={countyRules.liensRegistry.url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-crown hover:underline"
                    >
                      {countyRules.liensRegistry.flag}
                    </a>
                  </div>
                  {primeStatus.isPrimeEstate && primeStatus.remainingSteps[0] && (
                    <p className="mt-1.5 text-[11px] text-muted-foreground">
                      Next: {primeStatus.remainingSteps[0]}
                    </p>
                  )}
                  <div className="mt-3 flex items-center justify-between border-t border-border/60 pt-2.5 text-[11px] text-muted-foreground">
                    <span>Retrieved: {formatTimestamp(p.retrieved_at)}</span>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <a
                        href={googleSearchUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 hover:text-foreground"
                      >
                        <Search className="h-3 w-3" /> Google
                      </a>
                      <a
                        href={dirs.google}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 hover:text-foreground"
                      >
                        <Navigation className="h-3 w-3" /> Directions
                      </a>
                      {p.source_url && (
                        <a
                          href={p.source_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 hover:text-foreground"
                        >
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
