import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const CENSUS_GEOCODER_URL = "https://geocoding.geo.census.gov/geocoder/locations/onelineaddress";

async function geocodeAddressWithCensus(
  address: string,
  city: string,
  state: string,
  zip?: string | null,
): Promise<{ latitude: number; longitude: number } | null> {
  const oneLine = [address, city, state, zip ?? ""].filter(Boolean).join(", ");
  const params = new URLSearchParams({
    address: oneLine,
    benchmark: "Public_AR_Current",
    format: "json",
  });
  try {
    const res = await fetch(`${CENSUS_GEOCODER_URL}?${params.toString()}`, {
      headers: { "User-Agent": "RoyaltyEstatesGeocoder/1.0" },
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      result?: {
        addressMatches?: Array<{ coordinates?: { x?: number; y?: number } }>;
      };
    };
    const coords = json.result?.addressMatches?.[0]?.coordinates;
    if (
      typeof coords?.y === "number" &&
      typeof coords?.x === "number" &&
      Number.isFinite(coords.y) &&
      Number.isFinite(coords.x)
    ) {
      return { latitude: coords.y, longitude: coords.x };
    }
    return null;
  } catch {
    return null;
  }
}

export const geocodeMissingProperties = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data: pending, error } = await supabase
      .from("properties")
      .select("id, address, city, state, zip")
      .eq("user_id", userId)
      .is("latitude", null)
      .is("geocoded_at", null)
      .limit(15);

    if (error) throw new Error(error.message);
    const rows = pending ?? [];
    let geocodedCount = 0;
    let failedCount = 0;
    const nowIso = new Date().toISOString();

    for (const row of rows) {
      if (!row.address || row.address.includes("Address Unverified")) {
        await supabase
          .from("properties")
          .update({ geocoded_at: nowIso })
          .eq("id", row.id)
          .eq("user_id", userId);
        failedCount += 1;
        continue;
      }
      const coords = await geocodeAddressWithCensus(row.address, row.city, row.state, row.zip);
      if (coords) {
        const { error: updErr } = await supabase
          .from("properties")
          .update({
            latitude: coords.latitude,
            longitude: coords.longitude,
            geocoded_at: nowIso,
          })
          .eq("id", row.id)
          .eq("user_id", userId);
        if (!updErr) geocodedCount += 1;
      } else {
        await supabase
          .from("properties")
          .update({ geocoded_at: nowIso })
          .eq("id", row.id)
          .eq("user_id", userId);
        failedCount += 1;
      }
    }

    return { checked: rows.length, geocodedCount, failedCount };
  });

export const getPropertyStreetView = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { address: string; city?: string; state?: string }) => {
    const address = input.address?.trim() ?? "";
    if (!address) throw new Error("Address is required.");
    return {
      address,
      city: input.city?.trim() || "Decatur",
      state: input.state?.trim() || "GA",
    };
  })
  .handler(async ({ data }) => {
    const apiKey = process.env["GOOGLE_MAPS_API_KEY"];
    if (!apiKey) {
      return { available: false as const, dataUrl: null, reason: "missing_key" as const };
    }

    const location = `${data.address}, ${data.city}, ${data.state}`;
    try {
      const metaParams = new URLSearchParams({ location, key: apiKey });
      const metaRes = await fetch(
        `https://maps.googleapis.com/maps/api/streetview/metadata?${metaParams.toString()}`,
      );
      if (!metaRes.ok) {
        return { available: false as const, dataUrl: null, reason: "unavailable" as const };
      }
      const meta = (await metaRes.json()) as { status?: string };
      if (meta.status !== "OK") {
        return { available: false as const, dataUrl: null, reason: "no_imagery" as const };
      }

      const imgParams = new URLSearchParams({
        size: "600x340",
        location,
        key: apiKey,
      });
      const imgRes = await fetch(
        `https://maps.googleapis.com/maps/api/streetview?${imgParams.toString()}`,
      );
      if (!imgRes.ok) {
        return { available: false as const, dataUrl: null, reason: "unavailable" as const };
      }
      const buf = await imgRes.arrayBuffer();
      const bytes = new Uint8Array(buf);
      let binary = "";
      for (let i = 0; i < bytes.length; i += 1) {
        binary += String.fromCharCode(bytes[i] ?? 0);
      }
      const base64 = btoa(binary);
      return {
        available: true as const,
        dataUrl: `data:image/jpeg;base64,${base64}`,
        reason: null,
      };
    } catch {
      return { available: false as const, dataUrl: null, reason: "unavailable" as const };
    }
  });
