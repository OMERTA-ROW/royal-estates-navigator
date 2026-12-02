import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/integrations/supabase/types";
import {
  classifyDeKalbProperty,
  computeRedemptionDeadline,
  normalizeParcelId,
  type PriceStatus,
  type RedemptionStatus,
  type TaxSaleDateStatus,
} from "@/lib/dekalb";
import { getCountyRules } from "@/lib/county-rules";

export const DRLB_LISTINGS_URL = "https://drlb.org/property-listings";
export const COUNTY_OWNED_API_URL =
  "https://dcgis.dekalbcountyga.gov/hosted/rest/services/County_Owned_Property/FeatureServer/0/query";
export const DELINQUENT_TAX_API_URL =
  "https://dcgis.dekalbcountyga.gov/hosted/rest/services/Delinquent_Tax_Polygon/FeatureServer/0/query";
export const IASWORLD_PARCELS_API_URL =
  "https://dcgis.dekalbcountyga.gov/hosted/rest/services/PropertyAppraisal/Parcels_IASWorld/FeatureServer/0/query";

const USER_AGENT = "RoyaltyEstatesDeKalbSync/1.0 (official public-data reader)";

export interface ImportedPropertyCandidate {
  parcel_id: string;
  normalized_parcel_id: string;
  address: string;
  city: string;
  zip: string | null;
  property_type: string;
  acquisition_mode: string;
  readiness_bucket: "ready_now" | "1_90_days" | "91_365_days" | "unverified";
  title_instrument: "clear_title" | "deed" | "lien" | "redemption" | "unverified";
  redemption_deadline: string | null;
  tax_sale_date: string | null;
  tax_sale_date_status: TaxSaleDateStatus;
  tax_sale_source_url: string | null;
  redemption_status: RedemptionStatus;
  redemption_status_source: string | null;
  is_post_auction_leftover: boolean;
  scheduled_for_auction: boolean;
  other_liens_note: string;
  assessed_value: number | null;
  asking_price: number | null;
  back_taxes: number | null;
  price_status: PriceStatus;
  price_source: string | null;
  price_source_url: string | null;
  price_retrieved_at: string | null;
  source_name: string;
  source_url: string;
  retrieved_at: string;
  verification_status: string;
  notes: string;
}

export interface SourceSyncReport {
  source: string;
  url: string;
  status: "ok" | "error";
  fetched: number;
  imported: number;
  updated: number;
  retrievedAt: string;
  message: string;
}

function parseAddressParts(rawAddress: string): {
  address: string;
  city: string;
  zip: string | null;
} {
  const cleaned = rawAddress.replace(/^\*+/, "").replace(/\s+/g, " ").trim();
  const zipMatch = cleaned.match(/\b(\d{5})(?:-\d{4})?\b/);
  const zip = zipMatch ? (zipMatch[1] ?? null) : null;
  const gaMatch = cleaned.match(/^(.+?)[,\s]+([A-Za-z][A-Za-z\s]+?),?\s+GA\b/i);
  if (gaMatch && gaMatch[1] && gaMatch[2]) {
    return {
      address: gaMatch[1].replace(/,\s*$/, "").trim(),
      city: gaMatch[2].trim(),
      zip,
    };
  }
  return { address: cleaned, city: "Decatur", zip };
}

function extractDollarAmount(text: string): number | null {
  const match = text.match(
    /(?:price|minimum\s*offer|disposition\s*price|opening\s*bid|minimum\s*bid|payoff|redemption)[^$]{0,24}\$([0-9]{1,3}(?:,[0-9]{3})+|[0-9]{3,7})(?:\.\d{2})?/i,
  );
  const raw = match?.[1] ?? text.match(/\$([0-9]{1,3}(?:,[0-9]{3})+)(?:\.\d{2})?/)?.[1];
  if (!raw) return null;
  const num = Number(raw.replace(/,/g, ""));
  return Number.isFinite(num) && num >= 500 ? Math.round(num) : null;
}

export function parseDrlbListingsHtml(html: string): Array<{
  parcelId: string;
  address: string;
  city: string;
  zip: string | null;
  underLegalReview: boolean;
  listedPrice: number | null;
}> {
  const paragraphs = Array.from(html.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)).map((m) =>
    (m[1] ?? "")
      .replace(/<[^>]+>/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/&#8211;|&ndash;/g, "-")
      .replace(/\s+/g, " ")
      .trim(),
  );

  const results: Array<{
    parcelId: string;
    address: string;
    city: string;
    zip: string | null;
    underLegalReview: boolean;
    listedPrice: number | null;
  }> = [];

  for (let i = 0; i < paragraphs.length; i++) {
    const line = paragraphs[i] ?? "";
    const parcelMatch = line.match(
      /PARCEL\s*ID\s*[:#]?\s*(\d{2}[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{3})/i,
    );
    if (!parcelMatch || !parcelMatch[1]) continue;
    const prevLine = paragraphs[i - 1] ?? "";
    if (!prevLine || /UNDER\s+LEGAL\s+REVIEW/i.test(prevLine)) continue;
    const underLegalReview = prevLine.startsWith("*");
    const parts = parseAddressParts(prevLine);
    const nextLine = paragraphs[i + 1] ?? "";
    const listedPrice =
      extractDollarAmount(line) ?? extractDollarAmount(prevLine) ?? extractDollarAmount(nextLine);
    results.push({
      parcelId: parcelMatch[1].replace(/\s+/g, " ").trim(),
      address: parts.address,
      city: parts.city,
      zip: parts.zip,
      underLegalReview,
      listedPrice,
    });
  }
  return results;
}

interface IasWorldParcel {
  PARCELID?: string | null;
  SITEADDRESS?: string | null;
  CITY?: string | null;
  ZIP?: string | null;
  CLASSDSCRP?: string | null;
  OWNERNME1?: string | null;
  RESFLRAREA?: number | null;
  TOTAPR1?: number | null;
  CNTASSDVAL?: number | null;
}

function extractAssessedValue(ias: IasWorldParcel | undefined): number | null {
  if (!ias) return null;
  if (typeof ias.TOTAPR1 === "number" && Number.isFinite(ias.TOTAPR1) && ias.TOTAPR1 > 0) {
    return Math.round(ias.TOTAPR1);
  }
  if (typeof ias.CNTASSDVAL === "number" && Number.isFinite(ias.CNTASSDVAL) && ias.CNTASSDVAL > 0) {
    return Math.round(ias.CNTASSDVAL);
  }
  return null;
}

async function fetchIasWorldEnrichment(parcelIds: string[]): Promise<Map<string, IasWorldParcel>> {
  const map = new Map<string, IasWorldParcel>();
  if (parcelIds.length === 0) return map;

  const uniqueIds = Array.from(new Set(parcelIds.map((p) => p.trim()).filter(Boolean))).slice(
    0,
    50,
  );
  const inClause = uniqueIds.map((id) => `'${id.replace(/'/g, "''")}'`).join(",");
  const params = new URLSearchParams({
    where: `PARCELID IN (${inClause})`,
    outFields: "PARCELID,SITEADDRESS,CITY,ZIP,CLASSDSCRP,OWNERNME1,RESFLRAREA,TOTAPR1,CNTASSDVAL",
    returnGeometry: "false",
    f: "json",
  });

  try {
    const res = await fetch(`${IASWORLD_PARCELS_API_URL}?${params.toString()}`, {
      headers: { "User-Agent": USER_AGENT },
    });
    if (!res.ok) return map;
    const json = (await res.json()) as { features?: Array<{ attributes?: IasWorldParcel }> };
    for (const f of json.features ?? []) {
      const attr = f.attributes;
      if (attr?.PARCELID) {
        map.set(normalizeParcelId(attr.PARCELID), attr);
      }
    }
  } catch {
    // Enrichment is best-effort; callers fall back to primary source fields.
  }
  return map;
}

function isExcludedNonResidentialClass(classCode: string | null | undefined): boolean {
  if (!classCode) return false;
  const upper = classCode.trim().toUpperCase();
  // DeKalb CAMA class codes: C* = Commercial, I* = Industrial, U* = Utility
  return upper.startsWith("C") || upper.startsWith("I") || upper.startsWith("U");
}

async function importDrlbProperties(retrievedAt: string): Promise<{
  items: ImportedPropertyCandidate[];
  report: SourceSyncReport;
}> {
  try {
    const res = await fetch(DRLB_LISTINGS_URL, { headers: { "User-Agent": USER_AGENT } });
    if (!res.ok) {
      return {
        items: [],
        report: {
          source: "DeKalb Regional Land Bank Authority (DRLBA)",
          url: DRLB_LISTINGS_URL,
          status: "error",
          fetched: 0,
          imported: 0,
          updated: 0,
          retrievedAt,
          message: `HTTP ${res.status} from drlb.org`,
        },
      };
    }
    const html = await res.text();
    const parsed = parseDrlbListingsHtml(html);
    const enrichment = await fetchIasWorldEnrichment(parsed.map((p) => p.parcelId));

    const items: ImportedPropertyCandidate[] = parsed.map((row) => {
      const norm = normalizeParcelId(row.parcelId);
      const ias = enrichment.get(norm);
      const cls = classifyDeKalbProperty({
        sourceKind: "land_bank",
        underLegalReview: row.underLegalReview,
      });
      const floorNote =
        ias?.RESFLRAREA && ias.RESFLRAREA > 0
          ? `IASWorld residential floor area: ${ias.RESFLRAREA} sq ft.`
          : "Verify residential structure vs. vacant lot on DeKalb qPublic before applying.";
      return {
        parcel_id: row.parcelId,
        normalized_parcel_id: norm,
        address: row.address,
        city: ias?.CITY?.trim() || row.city,
        zip: ias?.ZIP?.trim() || row.zip,
        property_type:
          ias?.RESFLRAREA && ias.RESFLRAREA > 0
            ? "Single-Family Residential"
            : "Land Bank Residential Candidate (Verify Structure)",
        acquisition_mode: cls.acquisition_mode,
        readiness_bucket: cls.readiness_bucket,
        title_instrument: cls.title_instrument,
        redemption_deadline: null,
        tax_sale_date: null,
        tax_sale_date_status: "unverified",
        tax_sale_source_url: null,
        redemption_status: "not_applicable",
        redemption_status_source: "DRLBA direct non-auction inventory (drlb.org)",
        is_post_auction_leftover: true,
        scheduled_for_auction: false,
        other_liens_note: getCountyRules("DeKalb County, GA").liensRegistry.flag,
        assessed_value: extractAssessedValue(ias),
        asking_price: row.listedPrice,
        back_taxes: null,
        price_status: row.listedPrice != null ? "verified" : "unverified",
        price_source:
          row.listedPrice != null ? "DeKalb Regional Land Bank Authority (DRLBA)" : null,
        price_source_url: row.listedPrice != null ? DRLB_LISTINGS_URL : null,
        price_retrieved_at: row.listedPrice != null ? retrievedAt : null,
        source_name: "DeKalb Regional Land Bank Authority (DRLBA)",
        source_url: DRLB_LISTINGS_URL,
        retrieved_at: retrievedAt,
        verification_status: row.underLegalReview ? "under_legal_review" : "public_record_imported",
        notes: `${row.underLegalReview ? "Flagged UNDER LEGAL REVIEW on DRLBA site. " : ""}${floorNote} ${row.listedPrice != null ? `Listed DRLBA price: $${row.listedPrice.toLocaleString()}.` : "No fixed price posted on drlb.org (proposal-based sale — contact DRLBA at (404) 371-2041)."}`,
      };
    });

    return {
      items,
      report: {
        source: "DeKalb Regional Land Bank Authority (DRLBA)",
        url: DRLB_LISTINGS_URL,
        status: "ok",
        fetched: items.length,
        imported: 0,
        updated: 0,
        retrievedAt,
        message: `Parsed ${items.length} listed Land Bank parcel(s).`,
      },
    };
  } catch (err) {
    return {
      items: [],
      report: {
        source: "DeKalb Regional Land Bank Authority (DRLBA)",
        url: DRLB_LISTINGS_URL,
        status: "error",
        fetched: 0,
        imported: 0,
        updated: 0,
        retrievedAt,
        message: err instanceof Error ? err.message : "Failed to fetch DRLBA listings.",
      },
    };
  }
}

async function importCountyOwnedResidential(retrievedAt: string): Promise<{
  items: ImportedPropertyCandidate[];
  report: SourceSyncReport;
}> {
  const params = new URLSearchParams({
    where: "(ZONING LIKE 'R%' OR CLASSDSCRP LIKE 'R%') AND SITEADDRESS IS NOT NULL",
    outFields: "PARCELID,OWNER,SITEADDRESS,CLASSDSCRP,ZONING,INSTRUMENTTYPE,BOOK,PAGE",
    resultRecordCount: "25",
    returnGeometry: "false",
    f: "json",
  });
  const queryUrl = `${COUNTY_OWNED_API_URL}?${params.toString()}`;
  try {
    const res = await fetch(queryUrl, { headers: { "User-Agent": USER_AGENT } });
    if (!res.ok) {
      return {
        items: [],
        report: {
          source: "DeKalb County GIS — County-Owned Property",
          url: COUNTY_OWNED_API_URL,
          status: "error",
          fetched: 0,
          imported: 0,
          updated: 0,
          retrievedAt,
          message: `HTTP ${res.status} from DeKalb GIS`,
        },
      };
    }
    const json = (await res.json()) as {
      features?: Array<{
        attributes?: {
          PARCELID?: string | null;
          OWNER?: string | null;
          SITEADDRESS?: string | null;
          CLASSDSCRP?: string | null;
          ZONING?: string | null;
          INSTRUMENTTYPE?: string | null;
          BOOK?: string | null;
          PAGE?: string | null;
        };
      }>;
    };

    const rawCountyFeatures = (json.features ?? [])
      .map((f) => f.attributes)
      .filter((a): a is NonNullable<typeof a> => !!a?.PARCELID && !!a?.SITEADDRESS);
    const enrichment = await fetchIasWorldEnrichment(rawCountyFeatures.map((a) => a.PARCELID!));

    const items: ImportedPropertyCandidate[] = [];
    for (const a of rawCountyFeatures) {
      const norm = normalizeParcelId(a.PARCELID!);
      if (!norm) continue;
      const ias = enrichment.get(norm);
      const parts = parseAddressParts(a.SITEADDRESS!);
      const cls = classifyDeKalbProperty({
        sourceKind: "county_owned",
        instrumentCode: a.INSTRUMENTTYPE ?? null,
      });
      const deedRef = a.BOOK && a.PAGE ? `Deed Book ${a.BOOK} Page ${a.PAGE}. ` : "";
      items.push({
        parcel_id: a.PARCELID!.trim(),
        normalized_parcel_id: norm,
        address: parts.address,
        city: ias?.CITY?.trim() || parts.city,
        zip: ias?.ZIP?.trim() || parts.zip,
        property_type: `Residential-Zoned County Property (${a.ZONING ?? a.CLASSDSCRP ?? "R"})`,
        acquisition_mode: cls.acquisition_mode,
        readiness_bucket: cls.readiness_bucket,
        title_instrument: cls.title_instrument,
        redemption_deadline: null,
        tax_sale_date: null,
        tax_sale_date_status: "unverified",
        tax_sale_source_url: null,
        redemption_status: "not_applicable",
        redemption_status_source: "DeKalb County GIS County-Owned inventory (O.C.G.A. § 36-9-3)",
        is_post_auction_leftover: true,
        scheduled_for_auction: false,
        other_liens_note: getCountyRules("DeKalb County, GA").liensRegistry.flag,
        assessed_value: extractAssessedValue(ias),
        asking_price: null,
        back_taxes: null,
        price_status: "unverified",
        price_source: null,
        price_source_url: null,
        price_retrieved_at: null,
        source_name: "DeKalb County GIS — County-Owned Property",
        source_url: COUNTY_OWNED_API_URL,
        retrieved_at: retrievedAt,
        verification_status: "public_record_imported",
        notes: `Owner: ${a.OWNER ?? "DEKALB COUNTY"}. Zoning: ${a.ZONING ?? "Unverified"}. ${deedRef}Fixed price not published in GIS FeatureServer — contact DeKalb County GIS at (404) 371-2257 for O.C.G.A. § 36-9-3 surplus appraisal.`,
      });
    }

    return {
      items,
      report: {
        source: "DeKalb County GIS — County-Owned Property",
        url: COUNTY_OWNED_API_URL,
        status: "ok",
        fetched: items.length,
        imported: 0,
        updated: 0,
        retrievedAt,
        message: `Fetched ${items.length} residential-zoned county-owned parcel(s).`,
      },
    };
  } catch (err) {
    return {
      items: [],
      report: {
        source: "DeKalb County GIS — County-Owned Property",
        url: COUNTY_OWNED_API_URL,
        status: "error",
        fetched: 0,
        imported: 0,
        updated: 0,
        retrievedAt,
        message: err instanceof Error ? err.message : "Failed to query County-Owned Property API.",
      },
    };
  }
}

async function importDelinquentTaxProperties(retrievedAt: string): Promise<{
  items: ImportedPropertyCandidate[];
  report: SourceSyncReport;
}> {
  const params = new URLSearchParams({
    where: "PARID IS NOT NULL",
    orderByFields: "SALEDATE DESC, TAXYR DESC",
    outFields: "PARID,CASESTAT,SALEDATE,TAXYR,ZIP1,EXCODE",
    resultRecordCount: "30",
    returnGeometry: "false",
    f: "json",
  });
  const queryUrl = `${DELINQUENT_TAX_API_URL}?${params.toString()}`;
  try {
    const res = await fetch(queryUrl, { headers: { "User-Agent": USER_AGENT } });
    if (!res.ok) {
      return {
        items: [],
        report: {
          source: "DeKalb County GIS — Delinquent Tax & Tax-Sale Parcels",
          url: DELINQUENT_TAX_API_URL,
          status: "error",
          fetched: 0,
          imported: 0,
          updated: 0,
          retrievedAt,
          message: `HTTP ${res.status} from DeKalb Delinquent Tax API`,
        },
      };
    }
    const json = (await res.json()) as {
      features?: Array<{
        attributes?: {
          PARID?: string | null;
          CASESTAT?: string | null;
          SALEDATE?: number | null;
          TAXYR?: number | null;
          ZIP1?: string | null;
          EXCODE?: string | null;
        };
      }>;
    };

    const rawFeatures = (json.features ?? [])
      .map((f) => f.attributes)
      .filter((a): a is NonNullable<typeof a> => !!a?.PARID);
    const enrichment = await fetchIasWorldEnrichment(rawFeatures.map((a) => a.PARID!));

    const items: ImportedPropertyCandidate[] = [];
    for (const a of rawFeatures) {
      const parcelId = a.PARID!.trim();
      const norm = normalizeParcelId(parcelId);
      if (!norm) continue;
      const ias = enrichment.get(norm);
      if (isExcludedNonResidentialClass(ias?.CLASSDSCRP)) continue;

      const redemptionDeadline = computeRedemptionDeadline(a.SALEDATE ?? null);
      const hasSaleDate = a.SALEDATE != null && redemptionDeadline !== null;
      const cls = classifyDeKalbProperty({
        sourceKind: hasSaleDate ? "tax_sale" : "delinquent_tax",
        redemptionDeadline,
      });

      const addressParts = ias?.SITEADDRESS
        ? parseAddressParts(ias.SITEADDRESS)
        : {
            address: `Parcel ${parcelId} (Address Unverified)`,
            city: "Decatur",
            zip: a.ZIP1 ?? null,
          };

      const saleDateText = hasSaleDate
        ? `Tax Sale Date: ${new Date(a.SALEDATE!).toISOString().slice(0, 10)}.`
        : "No tax sale date recorded yet.";
      const taxSaleIso = hasSaleDate ? new Date(a.SALEDATE!).toISOString().slice(0, 10) : null;
      const daysLeft = redemptionDeadline
        ? Math.round(
            (new Date(`${redemptionDeadline}T00:00:00Z`).getTime() - Date.now()) / 86_400_000,
          )
        : null;
      const redemptionStatus: RedemptionStatus =
        daysLeft === null
          ? "unverified"
          : daysLeft <= 0
            ? "over"
            : daysLeft <= 90
              ? "ending_soon"
              : "open";
      items.push({
        parcel_id: parcelId,
        normalized_parcel_id: norm,
        address: addressParts.address,
        city: ias?.CITY?.trim() || addressParts.city,
        zip: ias?.ZIP?.trim() || a.ZIP1 || addressParts.zip,
        property_type:
          ias?.RESFLRAREA && ias.RESFLRAREA > 0
            ? "Single-Family Residential"
            : "Residential / Verify Structure",
        acquisition_mode: cls.acquisition_mode,
        readiness_bucket: cls.readiness_bucket,
        title_instrument: cls.title_instrument,
        redemption_deadline: redemptionDeadline,
        tax_sale_date: taxSaleIso,
        tax_sale_date_status: taxSaleIso ? "confirmed" : "unverified",
        tax_sale_source_url: taxSaleIso ? DELINQUENT_TAX_API_URL : null,
        redemption_status: redemptionStatus,
        redemption_status_source: taxSaleIso
          ? "Estimated from 12-month O.C.G.A. § 48-4-40 window on GIS SALEDATE (barment/redemption not confirmed in court records)"
          : null,
        is_post_auction_leftover: false,
        scheduled_for_auction: false,
        other_liens_note: getCountyRules("DeKalb County, GA").liensRegistry.flag,
        assessed_value: extractAssessedValue(ias),
        asking_price: null,
        back_taxes: null,
        price_status: "unverified",
        price_source: null,
        price_source_url: null,
        price_retrieved_at: null,
        source_name: "DeKalb County GIS — Delinquent Tax & Tax-Sale Parcels",
        source_url: DELINQUENT_TAX_API_URL,
        retrieved_at: retrievedAt,
        verification_status: "public_record_imported",
        notes: `${saleDateText} Tax Year: ${a.TAXYR ?? "Unverified"}. Case Status: ${a.CASESTAT ?? "Unverified"}. Payoff/FiFa & opening bid not in GIS polygon feed — contact DeKalb Tax Commissioner at (404) 298-4000.`,
      });
    }

    return {
      items,
      report: {
        source: "DeKalb County GIS — Delinquent Tax & Tax-Sale Parcels",
        url: DELINQUENT_TAX_API_URL,
        status: "ok",
        fetched: items.length,
        imported: 0,
        updated: 0,
        retrievedAt,
        message: `Fetched ${items.length} delinquent/tax-sale residential candidate(s) with IASWorld enrichment.`,
      },
    };
  } catch (err) {
    return {
      items: [],
      report: {
        source: "DeKalb County GIS — Delinquent Tax & Tax-Sale Parcels",
        url: DELINQUENT_TAX_API_URL,
        status: "error",
        fetched: 0,
        imported: 0,
        updated: 0,
        retrievedAt,
        message: err instanceof Error ? err.message : "Failed to query Delinquent Tax API.",
      },
    };
  }
}

export async function syncDeKalbCountyDataForUser(
  supabase: SupabaseClient<Database>,
  userId: string,
  triggerType: "manual" | "scheduled",
): Promise<{
  status: "completed" | "partial" | "failed";
  importedCount: number;
  updatedCount: number;
  retrievedAt: string;
  sources: SourceSyncReport[];
}> {
  const retrievedAt = new Date().toISOString();

  const [drlb, countyOwned, delinquent] = await Promise.all([
    importDrlbProperties(retrievedAt),
    importCountyOwnedResidential(retrievedAt),
    importDelinquentTaxProperties(retrievedAt),
  ]);

  const sources: SourceSyncReport[] = [drlb.report, countyOwned.report, delinquent.report];
  const allByNorm = new Map<
    string,
    { item: ImportedPropertyCandidate; report: SourceSyncReport }
  >();

  // Priority order: DRLBA Land Bank > County-Owned > Delinquent/Tax-Sale
  for (const [items, report] of [
    [delinquent.items, delinquent.report],
    [countyOwned.items, countyOwned.report],
    [drlb.items, drlb.report],
  ] as const) {
    for (const item of items) {
      allByNorm.set(item.normalized_parcel_id, { item, report });
    }
  }

  const { data: existingRows } = await supabase
    .from("properties")
    .select("id, normalized_parcel_id, price_status")
    .eq("user_id", userId);

  const existingMap = new Map<string, { id: string; price_status: string }>();
  for (const row of existingRows ?? []) {
    existingMap.set(row.normalized_parcel_id, { id: row.id, price_status: row.price_status });
  }

  let importedCount = 0;
  let updatedCount = 0;

  for (const { item, report } of allByNorm.values()) {
    const existing = existingMap.get(item.normalized_parcel_id);
    if (existing) {
      const preserveOwnerPrice = existing.price_status === "owner_entered";
      const pricePatch =
        !preserveOwnerPrice && item.price_status !== "unverified"
          ? {
              asking_price: item.asking_price,
              ...(item.back_taxes != null ? { back_taxes: item.back_taxes } : {}),
              price_status: item.price_status,
              price_source: item.price_source,
              price_source_url: item.price_source_url,
              price_retrieved_at: item.price_retrieved_at,
            }
          : {};
      const { error } = await supabase
        .from("properties")
        .update({
          readiness_bucket: item.readiness_bucket,
          title_instrument: item.title_instrument,
          acquisition_mode: item.acquisition_mode,
          redemption_deadline: item.redemption_deadline,
          tax_sale_date: item.tax_sale_date,
          tax_sale_date_status: item.tax_sale_date_status,
          tax_sale_source_url: item.tax_sale_source_url,
          redemption_status: item.redemption_status,
          redemption_status_source: item.redemption_status_source,
          is_post_auction_leftover: item.is_post_auction_leftover,
          scheduled_for_auction: item.scheduled_for_auction,
          other_liens_note: item.other_liens_note,
          ...(item.assessed_value != null ? { assessed_value: item.assessed_value } : {}),
          ...pricePatch,
          source_name: item.source_name,
          source_url: item.source_url,
          retrieved_at: item.retrieved_at,
          updated_at: retrievedAt,
        })
        .eq("id", existing.id)
        .eq("user_id", userId);
      if (!error) {
        updatedCount += 1;
        report.updated += 1;
      }
    } else {
      const { error } = await supabase.from("properties").insert({
        user_id: userId,
        county: "DeKalb County, GA",
        parcel_id: item.parcel_id,
        normalized_parcel_id: item.normalized_parcel_id,
        address: item.address,
        city: item.city,
        state: "GA",
        zip: item.zip,
        property_type: item.property_type,
        acquisition_mode: item.acquisition_mode,
        readiness_bucket: item.readiness_bucket,
        title_instrument: item.title_instrument,
        asking_price: item.asking_price,
        back_taxes: item.back_taxes,
        assessed_value: item.assessed_value,
        price_status: item.price_status,
        price_source: item.price_source,
        price_source_url: item.price_source_url,
        price_retrieved_at: item.price_retrieved_at,
        redemption_deadline: item.redemption_deadline,
        tax_sale_date: item.tax_sale_date,
        tax_sale_date_status: item.tax_sale_date_status,
        tax_sale_source_url: item.tax_sale_source_url,
        redemption_status: item.redemption_status,
        redemption_status_source: item.redemption_status_source,
        is_post_auction_leftover: item.is_post_auction_leftover,
        scheduled_for_auction: item.scheduled_for_auction,
        other_liens_note: item.other_liens_note,
        source_name: item.source_name,
        source_url: item.source_url,
        retrieved_at: item.retrieved_at,
        verification_status: item.verification_status,
        notes: item.notes,
      });
      if (!error) {
        importedCount += 1;
        report.imported += 1;
      }
    }
  }

  const okCount = sources.filter((s) => s.status === "ok").length;
  const status: "completed" | "partial" | "failed" =
    okCount === sources.length ? "completed" : okCount > 0 ? "partial" : "failed";

  await supabase.from("county_sync_runs").insert({
    user_id: userId,
    trigger_type: triggerType,
    status,
    imported_count: importedCount,
    updated_count: updatedCount,
    sources_summary: sources as unknown as NonNullable<Json>,
    started_at: retrievedAt,
    completed_at: new Date().toISOString(),
  });

  return { status, importedCount, updatedCount, retrievedAt, sources };
}
