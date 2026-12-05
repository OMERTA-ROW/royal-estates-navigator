import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { getCountyRules, resolveCountyKey } from "@/lib/county-rules";

export const getPromotionState = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { loadPromotionState } = await import("@/lib/prime-promotion.server");
    return loadPromotionState(context.supabase, context.userId);
  });

export const savePrimeCriteria = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      eligible_areas: z.array(z.string().trim().min(1).max(120)).min(1).max(100),
      max_total_cost: z.number().finite().nonnegative().nullable(),
      require_road_access: z.boolean(),
      recheck_days: z.number().int().min(1).max(365),
    }),
  )
  .handler(async ({ context, data }) => {
    for (const area of data.eligible_areas) {
      if (!resolveCountyKey(area)) {
        throw new Error(`Unsupported or unknown county: "${area}".`);
      }
    }
    const { error } = await context.supabase.from("prime_owner_criteria").upsert({
      ...data,
      user_id: context.userId,
      configured: true,
      updated_at: new Date().toISOString(),
    });
    if (error) throw new Error("Could not save owner criteria.");
    return { ok: true };
  });

export const saveCountyEvidence = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      property_id: z.string().uuid(),
      source_name: z.string().trim().min(1).max(300),
      source_url: z.string().url().startsWith("https://"),
      direct_purchase_status: z.enum(["available", "sold", "withdrawn", "unverified"]),
      verified_at: z.string().datetime(),
      expires_at: z.string().datetime().nullable(),
      road_access_source_url: z.string().url().startsWith("https://").nullable(),
    }),
  )
  .handler(async ({ context, data }) => {
    if (Date.parse(data.verified_at) > Date.now())
      throw new Error("Verification date cannot be in the future.");
    if (data.expires_at && Date.parse(data.expires_at) <= Date.parse(data.verified_at))
      throw new Error("County expiration must be after verification.");
    const { data: parcel, error: parcelError } = await context.supabase
      .from("properties")
      .select("county, parcel_id")
      .eq("id", data.property_id)
      .eq("user_id", context.userId)
      .single();
    if (parcelError || !parcel) throw new Error("Parcel not found.");
    const rules = getCountyRules(parcel.county);
    const hosts = [
      rules.taxOffice.url,
      rules.surplusOffice.url,
      rules.landBankOffice.url,
      ...rules.openRecordsOffices.map((o) => o.url),
    ].map((url) => new URL(url).hostname.replace(/^www\./, ""));
    const hostname = new URL(data.source_url).hostname.replace(/^www\./, "");
    if (!hosts.some((host) => hostname === host || hostname.endsWith(`.${host}`)))
      throw new Error("Use an official county office or land bank source URL.");
    const { error } = await context.supabase.from("prime_county_evidence").insert({
      ...data,
      user_id: context.userId,
      county: parcel.county,
      parcel_id: parcel.parcel_id,
    });
    if (error) throw new Error("Could not save county evidence.");
    return { ok: true };
  });
