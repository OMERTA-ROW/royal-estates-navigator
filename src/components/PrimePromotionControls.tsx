import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  getPromotionState,
  saveCountyEvidence,
  savePrimeCriteria,
} from "@/lib/prime-promotion.functions";
import {
  getCountySettingsState,
  updateCountySetting,
} from "@/lib/county-settings.functions";
import {
  evaluatePromotion,
  INITIAL_ELIGIBLE_COUNTIES,
  type PromotionParcel,
} from "@/lib/prime-promotion";

type State = Awaited<ReturnType<typeof getPromotionState>>;
export function PrimePromotionControls({
  state,
  parcels,
}: {
  state: State;
  parcels: (PromotionParcel & { address: string })[];
}) {
  const criteria = state.criteria;
  const [areas, setAreas] = useState(
    (criteria?.eligible_areas.length ? criteria.eligible_areas : INITIAL_ELIGIBLE_COUNTIES).join(
      "; ",
    ),
  );
  const [budget, setBudget] = useState(criteria?.max_total_cost?.toString() ?? "");
  const [road, setRoad] = useState(
    criteria?.configured ? String(criteria.require_road_access) : "true",
  );
  const [interval, setInterval] = useState(criteria?.recheck_days ?? 30);
  const [parcelId, setParcelId] = useState("");
  const [busy, setBusy] = useState(false);
  const saveCriteria = useServerFn(savePrimeCriteria);
  const saveEvidence = useServerFn(saveCountyEvidence);
  const fetchCountySettings = useServerFn(getCountySettingsState);
  const saveCountySetting = useServerFn(updateCountySetting);
  const queryClient = useQueryClient();
  const { data: countyState } = useQuery({
    queryKey: ["county-settings"],
    queryFn: () => fetchCountySettings(),
  });
  const parcel = parcels.find((p) => p.id === parcelId);
  const decision = parcel ? evaluatePromotion(parcel, criteria, state.evidence) : null;
  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    try {
      await action();
      await queryClient.invalidateQueries({ queryKey: ["prime-promotion"] });
      toast.success("Saved privately.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save.");
    } finally {
      setBusy(false);
    }
  }
  const selectClass =
    "h-9 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground";
  return (
    <section className="space-y-4 border-y border-border py-5">
      <h2 className="text-sm font-semibold text-foreground">Prime Estates criteria</h2>
      <form
        className="grid gap-3 sm:grid-cols-2"
        onSubmit={(event) => {
          event.preventDefault();
          void run(() =>
            saveCriteria({
              data: {
                eligible_areas: areas
                  .split(";")
                  .map((v) => v.trim())
                  .filter(Boolean),
                max_total_cost: budget.trim() ? Number(budget) : null,
                require_road_access: road === "true",
                recheck_days: interval,
              },
            }),
          );
        }}
      >
        <label className="space-y-1 text-xs">
          Eligible counties
          <Input
            aria-label="Eligible counties"
            value={areas}
            onChange={(e) => setAreas(e.target.value)}
            required
          />
        </label>
        <label className="space-y-1 text-xs">
          Maximum asking price + known fees
          <Input
            aria-label="Maximum asking price plus known fees"
            type="number"
            min="0"
            step="0.01"
            placeholder="Unset"
            value={budget}
            onChange={(e) => setBudget(e.target.value)}
          />
        </label>
        <label className="space-y-1 text-xs">
          Documented road access
          <select
            aria-label="Documented road access"
            className={selectClass}
            required
            value={road}
            onChange={(e) => setRoad(e.target.value)}
          >
            <option value="">Choose requirement</option>
            <option value="true">Required</option>
            <option value="false">Not required</option>
          </select>
        </label>
        <label className="space-y-1 text-xs">
          Recheck interval (days)
          <Input
            aria-label="Recheck interval in days"
            type="number"
            min="1"
            max="365"
            required
            value={interval}
            onChange={(e) => setInterval(Number(e.target.value))}
          />
        </label>
        <Button type="submit" disabled={busy}>
          Save criteria
        </Button>
      </form>
      <details className="text-xs" open={!!parcelId}>
        <summary className="cursor-pointer font-semibold">
          Private county evidence review ({parcels.length})
        </summary>
        <form
          className="mt-3 grid gap-3 sm:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            const expiration = String(form.get("expiration") ?? "");
            void run(() =>
              saveEvidence({
                data: {
                  property_id: parcelId,
                  source_name: String(form.get("source")),
                  source_url: String(form.get("url")),
                  direct_purchase_status: String(form.get("status")) as
                    "available" | "sold" | "withdrawn" | "unverified",
                  verified_at: new Date(String(form.get("verified"))).toISOString(),
                  expires_at: expiration ? new Date(`${expiration}T00:00:00Z`).toISOString() : null,
                  road_access_source_url: String(form.get("roadUrl") ?? "").trim() || null,
                },
              }),
            );
          }}
        >
          <label className="space-y-1 sm:col-span-2">
            Parcel
            <select
              aria-label="County evidence parcel"
              className={selectClass}
              required
              value={parcelId}
              onChange={(e) => setParcelId(e.target.value)}
            >
              <option value="">Choose parcel</option>
              {parcels.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.parcel_id} — {p.address}
                </option>
              ))}
            </select>
          </label>
          {decision && (
            <div className="space-y-1 text-muted-foreground sm:col-span-2">
              <p>
                {decision.qualifies
                  ? "Eligible for Prime Estates"
                  : `Private review: ${decision.reasons.join(" ")}`}
              </p>
              {decision.evidence && (
                <p>
                  Latest:{" "}
                  <a
                    href={decision.evidence.source_url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-crown underline"
                  >
                    {decision.evidence.source_name}
                  </a>{" "}
                  · {decision.evidence.direct_purchase_status} · verified{" "}
                  {decision.evidence.verified_at} · recheck {decision.recheckAt ?? "Unverified"}
                </p>
              )}
            </div>
          )}
          <label className="space-y-1">
            County source name
            <Input name="source" aria-label="County source name" required />
          </label>
          <label className="space-y-1">
            County source URL
            <Input name="url" aria-label="County source URL" type="url" required />
          </label>
          <label className="space-y-1">
            County-confirmed status
            <select name="status" aria-label="County-confirmed status" className={selectClass}>
              <option value="unverified">Unverified</option>
              <option value="available">Direct purchase available</option>
              <option value="sold">Sold</option>
              <option value="withdrawn">Withdrawn</option>
            </select>
          </label>
          <label className="space-y-1">
            County verification date and time
            <Input
              name="verified"
              aria-label="County verification date and time"
              type="datetime-local"
              required
            />
          </label>
          <label className="space-y-1">
            County expiration date (optional)
            <Input name="expiration" aria-label="County expiration date" type="date" />
          </label>
          <label className="space-y-1">
            Road access document URL (optional)
            <Input name="roadUrl" aria-label="Road access document URL" type="url" />
          </label>
          <Button type="submit" disabled={busy || !parcelId}>
            Save county evidence
          </Button>
        </form>
      </details>
      <details className="rounded-md border border-border p-3 text-xs">
        <summary className="cursor-pointer font-medium text-foreground">
          Owner county settings ({countyState?.registry.length ?? 0} registered)
        </summary>
        <div className="mt-3 space-y-2">
          {(countyState?.registry ?? []).map((county) => {
            const setting = countyState?.settings.find((s) => s.county_key === county.county_key);
            const enabled = setting?.enabled ?? false;
            const coverage = setting?.coverage_status ?? "unverified";
            return (
              <div
                key={county.county_key}
                className="flex flex-wrap items-center justify-between gap-2 rounded border border-border px-3 py-2"
              >
                <div>
                  <div className="font-medium text-foreground">{county.label}</div>
                  <div className="text-muted-foreground">
                    Coverage: {coverage === "staging_validated" ? "Staging validated" : "Unverified"} · Discovery: Off
                  </div>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant={enabled ? "secondary" : "default"}
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      await saveCountySetting({
                        data: { county_key: county.county_key, enabled: !enabled },
                      });
                      await queryClient.invalidateQueries({ queryKey: ["county-settings"] });
                    })
                  }
                >
                  {enabled ? "Enabled" : "Disabled"}
                </Button>
              </div>
            );
          })}
          {(countyState?.audit.length ?? 0) > 0 && (
            <p className="text-muted-foreground">
              Last settings audit: {countyState?.audit[0]?.county_key} ({countyState?.audit[0]?.action})
            </p>
          )}
        </div>
      </details>
    </section>
  );
}
