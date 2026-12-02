export type ReadinessBucket = "ready_now" | "1_90_days" | "91_365_days" | "unverified";
export type TitleInstrument = "clear_title" | "deed" | "lien" | "redemption" | "unverified";
export type PriceStatus = "verified" | "estimated" | "owner_entered" | "unverified";
export type RedemptionStatus =
  "open" | "ending_soon" | "over" | "barred" | "not_applicable" | "unverified";
export type TaxSaleDateStatus = "confirmed" | "estimated" | "unverified";
export type AllInConfidence = "Verified" | "Estimated" | "Unverified";

export const REDEMPTION_STATUS_LABELS: Record<RedemptionStatus, string> = {
  open: "Open",
  ending_soon: "Ending soon",
  over: "Over",
  barred: "Barred (O.C.G.A. § 48-4-45)",
  not_applicable: "Direct inventory (No redemption)",
  unverified: "Unverified",
};

export function getDaysWithCounty(
  taxSaleDate: string | null | undefined,
  now: Date = new Date(),
): number | null {
  if (!taxSaleDate) return null;
  const parsed = new Date(`${taxSaleDate.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return null;
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const diff = Math.floor((todayUtc - parsed.getTime()) / 86_400_000);
  return diff >= 0 ? diff : null;
}

export interface QualifyingCheckInput {
  is_post_auction_leftover?: boolean | null | undefined;
  scheduled_for_auction?: boolean | null | undefined;
  redemption_status?: string | null | undefined;
  redemption_deadline?: string | null | undefined;
}

export function isQualifyingPrimeEstate(
  input: QualifyingCheckInput,
  now: Date = new Date(),
): { qualifies: boolean; reasons: string[] } {
  const reasons: string[] = [];

  if (input.is_post_auction_leftover !== true) {
    reasons.push("Not confirmed as post-auction leftover / county or DRLBA inventory");
  }
  if (input.scheduled_for_auction === true) {
    reasons.push("Scheduled for upcoming tax sale/auction");
  }

  const status = input.redemption_status ?? "unverified";
  const daysLeft = getDaysUntilDeadline(input.redemption_deadline, now);
  const redemptionSet =
    status === "over" ||
    status === "barred" ||
    status === "not_applicable" ||
    ((status === "open" || status === "ending_soon") && daysLeft !== null && daysLeft <= 365);

  if (!redemptionSet) {
    reasons.push("Redemption status not confirmed as over, barred, or ending within 12 months");
  }

  return { qualifies: reasons.length === 0, reasons };
}

export interface AllInDeedEstimate {
  estimatedAllIn: number | null;
  confidence: AllInConfidence;
  unconfirmedItems: string[];
}

export function computeAllInDeedEstimate(input: {
  askingPrice: number | null | undefined;
  backTaxes: number | null | undefined;
  additionalTaxLiens?: number | null | undefined;
  closingCosts: number | null | undefined;
  titleClearingCost?: number | null | undefined;
  priceStatus?: string | null | undefined;
  titleInstrument: string;
}): AllInDeedEstimate {
  const pos = (v: number | null | undefined): number | null =>
    v != null && Number.isFinite(v) && v > 0 ? v : null;

  const asking = pos(input.askingPrice);
  const taxes = pos(input.backTaxes);
  const extraLiens = pos(input.additionalTaxLiens);
  const closing = pos(input.closingCosts);
  const titleClear = pos(input.titleClearingCost);
  const baseCost = asking ?? taxes;
  const needsTitleClear = input.titleInstrument !== "clear_title";

  const unconfirmedItems: string[] = [];
  if (baseCost === null) unconfirmedItems.push("Asking price / tax payoff");
  if (extraLiens === null) unconfirmedItems.push("Additional delinquent tax years / FiFas");
  if (closing === null) unconfirmedItems.push("Recording & closing fees");
  if (needsTitleClear && titleClear === null) {
    unconfirmedItems.push("Quiet title / barment notice fees");
  }
  unconfirmedItems.push("Other liens (Check GSCCCA before buying)");

  if (baseCost === null) {
    return { estimatedAllIn: null, confidence: "Unverified", unconfirmedItems };
  }

  const total =
    baseCost +
    (asking !== null && taxes !== null ? taxes : 0) +
    (extraLiens ?? 0) +
    (closing ?? 0) +
    (needsTitleClear ? (titleClear ?? 0) : 0);

  const confidence: AllInConfidence =
    input.priceStatus === "verified" && unconfirmedItems.length <= 1 ? "Verified" : "Estimated";

  return { estimatedAllIn: total, confidence, unconfirmedItems };
}

export const PRICE_STATUS_LABELS: Record<PriceStatus, string> = {
  verified: "Verified (official source)",
  estimated: "Estimated",
  owner_entered: "Owner-entered",
  unverified: "Unverified",
};

export function resolvePriceStatus(input: {
  priceStatus?: string | null | undefined;
  askingPrice?: number | null | undefined;
  backTaxes?: number | null | undefined;
}): PriceStatus {
  const asking =
    input.askingPrice != null && Number.isFinite(input.askingPrice) && input.askingPrice > 0
      ? input.askingPrice
      : null;
  const taxes =
    input.backTaxes != null && Number.isFinite(input.backTaxes) && input.backTaxes > 0
      ? input.backTaxes
      : null;

  if (input.priceStatus === "verified" && asking !== null) return "verified";
  if (input.priceStatus === "owner_entered" && asking !== null) return "owner_entered";
  if (input.priceStatus === "estimated" && (asking !== null || taxes !== null)) return "estimated";
  if (asking !== null) return "owner_entered";
  if (taxes !== null) return "estimated";
  return "unverified";
}

export interface PriceContactGuidance {
  office: string;
  phone: string;
  url: string;
  instruction: string;
}

export function getPriceContactGuidance(input: {
  sourceName?: string | null | undefined;
  acquisitionMode?: string | null | undefined;
  titleInstrument?: string | null | undefined;
}): PriceContactGuidance {
  const combined = `${input.sourceName ?? ""} ${input.acquisitionMode ?? ""}`.toLowerCase();
  if (combined.includes("land bank") || combined.includes("drlba")) {
    return {
      office: "DeKalb Regional Land Bank Authority (DRLBA)",
      phone: "(404) 371-2041",
      url: "https://drlb.org/property-listings",
      instruction:
        "Contact DRLBA to request the current disposition price or minimum proposal amount for this parcel.",
    };
  }
  if (combined.includes("county surplus") || combined.includes("county-owned")) {
    return {
      office: "DeKalb County GIS — Surplus & County-Owned Property",
      phone: "(404) 371-2257",
      url: "https://dekalbcountyga.gov/departments/gis/surplus-county-property",
      instruction:
        "Contact DeKalb County GIS to request the O.C.G.A. § 36-9-3 surplus appraisal and fixed disposition price.",
    };
  }
  return {
    office: "DeKalb County Tax Commissioner",
    phone: "(404) 298-4000",
    url: "https://dekalbtax.org/",
    instruction:
      "Contact the DeKalb County Tax Commissioner with the parcel ID for the exact tax payoff / FiFa amount, opening bid, or redemption quote.",
  };
}

export const READINESS_BUCKETS: Array<{
  value: ReadinessBucket;
  label: string;
  description: string;
}> = [
  {
    value: "ready_now",
    label: "Ready Now",
    description: "Verified direct fixed-price residential purchase with clear path to closing.",
  },
  {
    value: "1_90_days",
    label: "1–90 Days",
    description: "Active title/redemption cure or county clearance expected within 90 days.",
  },
  {
    value: "91_365_days",
    label: "91–365 Days",
    description: "Longer redemption window or probate/quiet-title runway (3–12 months).",
  },
  {
    value: "unverified",
    label: "Unverified Leads",
    description: "Imported or noted parcel pending official DeKalb County verification.",
  },
];

export const TITLE_INSTRUMENTS: Array<{
  value: TitleInstrument;
  label: string;
  summary: string;
}> = [
  {
    value: "clear_title",
    label: "Clear Title",
    summary: "Insurable fee-simple residential title confirmed via title search.",
  },
  {
    value: "deed",
    label: "Deed",
    summary: "Tax deed, quitclaim, or warranty deed requiring chain-of-title check.",
  },
  {
    value: "lien",
    label: "Lien / FiFa",
    summary: "Tax lien or municipal FiFa — not ownership; requires payoff or foreclosure.",
  },
  {
    value: "redemption",
    label: "Redemption",
    summary: "Within Georgia statutory 12-month right-of-redemption window (O.C.G.A. § 48-4-40).",
  },
  {
    value: "unverified",
    label: "Unverified",
    summary: "Title instrument not yet verified against DeKalb Superior Court records.",
  },
];

export const DEKALB_DIRECTORY = [
  {
    office: "DeKalb County Tax Commissioner",
    purpose: "Property tax bills, delinquent tax status, FiFa records, and tax sale inquiries",
    phone: "(404) 298-4000",
    address: "4380 Memorial Dr, Suite 100, Decatur, GA 30032",
    url: "https://dekalbtax.org/",
    nextStep: "Verify current-year and prior-year delinquent balances by parcel ID before pricing.",
  },
  {
    office: "DeKalb County Property Appraisal (qPublic)",
    purpose: "Official parcel ID, residential classification, square footage, and owner of record",
    phone: "(404) 371-0841",
    address: "1300 Commerce Dr, Decatur, GA 30030",
    url: "https://qpublic.schneidercorp.com/Application.aspx?AppID=994&LayerID=20256&PageTypeID=2&PageID=8822",
    nextStep:
      "Confirm residential house classification (exclude vacant land) and record exact parcel ID.",
  },
  {
    office: "DeKalb Clerk of Superior Court — Real Estate & Deeds",
    purpose: "Recorded deeds, liens, security deeds, quiet-title orders, and redemption notices",
    phone: "(404) 371-2836",
    address: "556 N McDonough St, Decatur, GA 30030",
    url: "https://www.dksuperiorclerk.com/",
    nextStep: "Pull latest recorded deed and check for open liens or redemption notices (GSCCCA).",
  },
  {
    office: "Georgia Superior Court Clerks' Cooperative Authority (GSCCCA)",
    purpose: "Statewide deed, lien, and plat index (subscription required for document images)",
    phone: "(404) 327-9058",
    address: "1875 Century Blvd, Suite 100, Atlanta, GA 30345",
    url: "https://www.gsccca.org/",
    nextStep: "Use your GSCCCA account to download deed/lien PDFs and upload them in Documents.",
  },
  {
    office: "DeKalb Regional Land Bank Authority (DRLBA)",
    purpose:
      "Land-bank owned residential & vacant properties sold via direct application (not auction)",
    phone: "(404) 371-2041",
    address: "178 Sams St, Suite A3500, Decatur, GA 30030",
    url: "https://drlb.org/property-listings",
    nextStep:
      "Connected automatically via Refresh County Data. Confirm residential structure before applying.",
  },
  {
    office: "DeKalb County GIS — Surplus & County-Owned Property",
    purpose: "County-owned real estate holdings and O.C.G.A. § 36-9-3 surplus declaration process",
    phone: "(404) 371-2257",
    address: "178 Sams St, Decatur, GA 30030",
    url: "https://dekalbcountyga.gov/departments/gis/surplus-county-property",
    nextStep:
      "Connected via official ArcGIS REST FeatureServer. Surplus bid packages require a free GIS Hub account.",
  },
];

export const SOURCE_BLOCKERS = [
  {
    source: "DeKalb qPublic Parcel Portal",
    status: "Manual lookup / PDF import required",
    reason: "JavaScript-rendered county portal with bot protection; no public JSON API.",
  },
  {
    source: "DeKalb Tax Commissioner Excess Funds PDF",
    status: "Manual PDF import in Documents",
    reason:
      "Published as a formatted PDF (dekalbtax.org/wp-content/uploads/Excess-Funds-List.pdf) without a JSON/CSV feed. Download and upload in Documents for AI Stacy extraction.",
  },
  {
    source: "GSCCCA Deed & Lien Index",
    status: "Credentials required (not connected)",
    reason: "Paid statewide clerk subscription required to download deed/lien images.",
  },
  {
    source: "FMLS / GAMLS Comps Feed",
    status: "Not connected",
    reason: "Licensed MLS API credentials not configured. AI Stacy will never invent comps or ARV.",
  },
];

export const STACY_SUGGESTIONS = [
  {
    title: "DeKalb Fixed-Price Checklist",
    subtitle: "Deed vs. lien vs. redemption steps for a Decatur residential house",
    prompt:
      "Walk me through the exact verification steps for a fixed-price residential house in DeKalb County, GA — separating clear title, tax deed, lien, and Georgia's 12-month redemption window.",
  },
  {
    title: "Evaluate a County Record",
    subtitle: "Check parcel classification, back taxes, and title blockers",
    prompt:
      "I have a DeKalb County residential parcel to evaluate. Tell me what fields to pull from DeKalb Tax Commissioner, qPublic, and Superior Court Clerk so we can classify it into Ready Now, 1–90 Days, or 91–365 Days.",
  },
  {
    title: "All-In Acquisition Cost Audit",
    subtitle: "Break down fixed purchase price, rehab, back taxes, and closing costs",
    prompt:
      "Help me structure an all-in acquisition cost audit for a direct fixed-price residential purchase in DeKalb County, GA, including closing costs, title insurance, and Georgia transfer/intangible items.",
  },
];

export const STACY_MODELS = [
  { id: "openai/gpt-6-astra" as const, label: "GPT-6 Astra" },
  { id: "openai/gpt-6.1-terra" as const, label: "GPT-6.1 Terra" },
];

export type StacyModelId = (typeof STACY_MODELS)[number]["id"];

export function normalizeParcelId(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
}

export type RedemptionAlertWindow = "expired" | "30d" | "60d" | "90d" | null;

/**
 * Georgia O.C.G.A. § 48-4-40 grants a statutory 12-month right of redemption
 * following a tax sale date. Returns YYYY-MM-DD or null if input is invalid.
 */
export function computeRedemptionDeadline(
  saleDateInput: string | number | Date | null | undefined,
): string | null {
  if (saleDateInput == null || saleDateInput === "") return null;
  const d = new Date(saleDateInput);
  if (Number.isNaN(d.getTime())) return null;
  const deadline = new Date(Date.UTC(d.getUTCFullYear() + 1, d.getUTCMonth(), d.getUTCDate()));
  return deadline.toISOString().slice(0, 10);
}

/**
 * Returns days remaining until a YYYY-MM-DD redemption deadline (negative if expired).
 */
export function getDaysUntilDeadline(
  deadlineIso: string | null | undefined,
  now: Date = new Date(),
): number | null {
  if (!deadlineIso) return null;
  const parsed = new Date(`${deadlineIso.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return null;
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Math.round((parsed.getTime() - todayUtc) / 86_400_000);
}

/**
 * Classifies a redemption deadline into 30-, 60-, or 90-day alert windows (or expired).
 */
export function getRedemptionAlertWindow(
  deadlineIso: string | null | undefined,
  now: Date = new Date(),
): RedemptionAlertWindow {
  const days = getDaysUntilDeadline(deadlineIso, now);
  if (days === null) return null;
  if (days < 0) return "expired";
  if (days <= 30) return "30d";
  if (days <= 60) return "60d";
  if (days <= 90) return "90d";
  return null;
}

export interface DeKalbClassificationInput {
  sourceKind: "land_bank" | "county_owned" | "tax_sale" | "delinquent_tax";
  instrumentCode?: string | null;
  redemptionDeadline?: string | null;
  underLegalReview?: boolean;
  now?: Date;
}

export interface DeKalbClassificationResult {
  readiness_bucket: ReadinessBucket;
  title_instrument: TitleInstrument;
  acquisition_mode: string;
}

export function classifyDeKalbProperty(
  input: DeKalbClassificationInput,
): DeKalbClassificationResult {
  const now = input.now ?? new Date();
  const inst = (input.instrumentCode ?? "").trim().toUpperCase();

  if (input.sourceKind === "land_bank") {
    return {
      readiness_bucket: input.underLegalReview ? "1_90_days" : "ready_now",
      title_instrument: "deed",
      acquisition_mode: "Land Bank Direct Application (Non-Auction)",
    };
  }

  if (input.sourceKind === "county_owned") {
    const titleInstrument: TitleInstrument =
      inst === "WD" ? "clear_title" : inst === "QC" || inst === "TD" ? "deed" : "unverified";
    return {
      readiness_bucket: "1_90_days",
      title_instrument: titleInstrument,
      acquisition_mode: "County Surplus Direct Purchase (O.C.G.A. § 36-9-3)",
    };
  }

  if (input.sourceKind === "tax_sale") {
    const days = getDaysUntilDeadline(input.redemptionDeadline, now);
    if (days === null) {
      return {
        readiness_bucket: "unverified",
        title_instrument: "deed",
        acquisition_mode: "Tax-Deed Post-Redemption Inquiry",
      };
    }
    if (days <= 0) {
      return {
        readiness_bucket: "ready_now",
        title_instrument: "deed",
        acquisition_mode: "Tax-Deed (Redemption Period Ended)",
      };
    }
    if (days <= 90) {
      return {
        readiness_bucket: "1_90_days",
        title_instrument: "redemption",
        acquisition_mode: "Tax-Deed (Redemption Ending ≤90 Days)",
      };
    }
    return {
      readiness_bucket: "91_365_days",
      title_instrument: "redemption",
      acquisition_mode: "Tax-Deed (Within 12-Month Redemption)",
    };
  }

  return {
    readiness_bucket: "91_365_days",
    title_instrument: "lien",
    acquisition_mode: "Delinquent-Tax Pre-Sale Watchlist",
  };
}

export interface AcquisitionCostInput {
  askingPrice: number;
  estimatedRehab: number;
  backTaxes: number;
  closingCosts: number;
  titleBuffer?: number;
}

export interface AcquisitionCostResult {
  totalAllIn: number;
  purchaseSharePct: number;
  rehabAndCureTotal: number;
  valid: boolean;
  error?: string;
}

export function calculateAcquisitionCosts(input: AcquisitionCostInput): AcquisitionCostResult {
  const values = [
    input.askingPrice,
    input.estimatedRehab,
    input.backTaxes,
    input.closingCosts,
    input.titleBuffer ?? 0,
  ];
  if (values.some((v) => !Number.isFinite(v) || v < 0)) {
    return {
      totalAllIn: 0,
      purchaseSharePct: 0,
      rehabAndCureTotal: 0,
      valid: false,
      error: "All cost fields must be non-negative numbers.",
    };
  }
  const rehabAndCureTotal =
    input.estimatedRehab + input.backTaxes + input.closingCosts + (input.titleBuffer ?? 0);
  const totalAllIn = input.askingPrice + rehabAndCureTotal;
  const purchaseSharePct = totalAllIn > 0 ? Math.round((input.askingPrice / totalAllIn) * 100) : 0;
  return { totalAllIn, purchaseSharePct, rehabAndCureTotal, valid: true };
}

export function formatCurrency(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "Unverified";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(value);
}

export function formatTimestamp(value: string | null | undefined): string {
  if (!value) return "Not retrieved";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "Invalid date";
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export interface DiscountScoreResult {
  acquisitionCost: number | null;
  assessedValue: number | null;
  discountPct: number | null;
  centsOnDollar: number | null;
  label: string;
}

/**
 * "Pennies on the Dollar" discount score: compares acquisition cost
 * (asking_price, or back_taxes when asking_price is absent) against official
 * DeKalb County IASWorld assessed/appraised value. Never invents missing values.
 */
export function computeDiscountScore(input: {
  askingPrice: number | null | undefined;
  backTaxes: number | null | undefined;
  assessedValue: number | null | undefined;
}): DiscountScoreResult {
  const asking =
    input.askingPrice != null && Number.isFinite(input.askingPrice) && input.askingPrice > 0
      ? input.askingPrice
      : null;
  const taxes =
    input.backTaxes != null && Number.isFinite(input.backTaxes) && input.backTaxes > 0
      ? input.backTaxes
      : null;
  const acquisitionCost = asking ?? taxes;
  const assessedValue =
    input.assessedValue != null && Number.isFinite(input.assessedValue) && input.assessedValue > 0
      ? input.assessedValue
      : null;

  if (acquisitionCost === null || assessedValue === null) {
    return {
      acquisitionCost,
      assessedValue,
      discountPct: null,
      centsOnDollar: null,
      label: "Unverified",
    };
  }

  const discountPct = Math.round(((assessedValue - acquisitionCost) / assessedValue) * 100);
  const centsOnDollar = Math.round((acquisitionCost / assessedValue) * 100);
  return {
    acquisitionCost,
    assessedValue,
    discountPct,
    centsOnDollar,
    label: `${discountPct}% off (${centsOnDollar}¢/$)`,
  };
}

const READINESS_PRIORITY: Record<string, number> = {
  ready_now: 0,
  "1_90_days": 1,
  "91_365_days": 2,
  unverified: 3,
};

export interface RankableProperty {
  readiness_bucket: string;
  asking_price: number | null;
  back_taxes: number | null;
  assessed_value: number | null;
  updated_at?: string | null;
}

/**
 * Ranks properties by readiness ("ready_now" first) and then biggest
 * pennies-on-the-dollar discount first (unverified discounts last).
 */
export function rankPropertiesByDiscount<T extends RankableProperty>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const pa = READINESS_PRIORITY[a.readiness_bucket] ?? 4;
    const pb = READINESS_PRIORITY[b.readiness_bucket] ?? 4;
    if (pa !== pb) return pa - pb;

    const da = computeDiscountScore({
      askingPrice: a.asking_price,
      backTaxes: a.back_taxes,
      assessedValue: a.assessed_value,
    }).discountPct;
    const db = computeDiscountScore({
      askingPrice: b.asking_price,
      backTaxes: b.back_taxes,
      assessedValue: b.assessed_value,
    }).discountPct;

    if (da !== null && db !== null && da !== db) return db - da;
    if (da !== null && db === null) return -1;
    if (da === null && db !== null) return 1;

    const ta = a.updated_at ? new Date(a.updated_at).getTime() : 0;
    const tb = b.updated_at ? new Date(b.updated_at).getTime() : 0;
    return tb - ta;
  });
}

export function buildGoogleListingSearchUrl(
  address: string,
  city = "Decatur",
  state = "GA",
): string {
  const query = `${address}, ${city}, ${state} real estate listing`;
  return `https://www.google.com/search?q=${encodeURIComponent(query)}`;
}

export function buildDirectionsUrls(input: {
  address: string;
  city?: string | null;
  state?: string | null;
  latitude?: number | null;
  longitude?: number | null;
}): { google: string; apple: string } {
  const dest =
    input.latitude != null && input.longitude != null
      ? `${input.latitude},${input.longitude}`
      : `${input.address}, ${input.city ?? "Decatur"}, ${input.state ?? "GA"}`;
  return {
    google: `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(dest)}`,
    apple: `https://maps.apple.com/?daddr=${encodeURIComponent(dest)}`,
  };
}

export function haversineMiles(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 3958.8;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10;
}

function csvEscape(value: string | number | null | undefined): string {
  if (value == null) return "";
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export interface CsvExportProperty {
  parcel_id: string;
  address: string;
  city: string;
  state: string;
  zip: string | null;
  readiness_bucket: string;
  title_instrument: string;
  acquisition_mode: string;
  asking_price: number | null;
  back_taxes: number | null;
  assessed_value: number | null;
  price_status?: string | null;
  redemption_deadline: string | null;
  source_name: string | null;
  source_url: string | null;
  retrieved_at: string | null;
}

export function buildPropertiesCsv(items: CsvExportProperty[]): string {
  const headers = [
    "Parcel ID",
    "Address",
    "City",
    "State",
    "Zip",
    "Readiness",
    "Title Instrument",
    "Acquisition Mode",
    "Acquisition Cost",
    "Price Status",
    "County Assessed Value",
    "Discount Score",
    "Redemption Deadline",
    "Source",
    "Source Link",
    "Retrieved At",
  ];

  const rows = items.map((p) => {
    const score = computeDiscountScore({
      askingPrice: p.asking_price,
      backTaxes: p.back_taxes,
      assessedValue: p.assessed_value,
    });
    const bucketLabel =
      READINESS_BUCKETS.find((b) => b.value === p.readiness_bucket)?.label ?? p.readiness_bucket;
    const titleLabel =
      TITLE_INSTRUMENTS.find((t) => t.value === p.title_instrument)?.label ?? p.title_instrument;
    const priceStatusLabel =
      PRICE_STATUS_LABELS[
        resolvePriceStatus({
          priceStatus: p.price_status,
          askingPrice: p.asking_price,
          backTaxes: p.back_taxes,
        })
      ];
    return [
      p.parcel_id,
      p.address,
      p.city,
      p.state,
      p.zip ?? "",
      bucketLabel,
      titleLabel,
      p.acquisition_mode,
      score.acquisitionCost != null ? score.acquisitionCost : "Unverified",
      priceStatusLabel,
      score.assessedValue != null ? score.assessedValue : "Unverified",
      score.label,
      p.redemption_deadline ?? "",
      p.source_name ?? "",
      p.source_url ?? "",
      p.retrieved_at ?? "",
    ]
      .map(csvEscape)
      .join(",");
  });

  return [headers.map(csvEscape).join(","), ...rows].join("\r\n");
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export const LEGAL_DISCLAIMER =
  "Not legal advice - consult a licensed Georgia attorney or legal aid for legal matters.";

export interface PrimeEstateStatus {
  isPrimeEstate: boolean;
  reason: string;
  remainingSteps: string[];
}

/**
 * Tags properties where the deed can be obtained at payment or within a few
 * months (land bank, county surplus, tax deeds past or near redemption) as
 * "Prime Estates" and lists every remaining step transparently.
 */
export function evaluatePrimeEstate(input: {
  readiness_bucket: string;
  title_instrument: string;
  acquisition_mode: string;
  redemption_deadline?: string | null;
}): PrimeEstateStatus {
  const mode = input.acquisition_mode.toLowerCase();
  const isLandBank = mode.includes("land bank");
  const isCountySurplus = mode.includes("county surplus");
  const isTaxDeed = mode.includes("tax-deed") || mode.includes("tax deed");

  const isPrimeEstate =
    input.readiness_bucket === "ready_now" || input.readiness_bucket === "1_90_days";

  const remainingSteps: string[] = [];

  if (isLandBank) {
    remainingSteps.push("Submit DRLBA direct application & proposal (no auction)");
    remainingSteps.push("DeKalb Regional Land Bank Authority board approval");
    if (input.readiness_bucket === "1_90_days") {
      remainingSteps.push("Clear DRLBA legal review status before closing");
    }
    remainingSteps.push("Record deed & PT-61 with DeKalb Superior Court Clerk");
  } else if (isCountySurplus) {
    remainingSteps.push("Verify O.C.G.A. § 36-9-3 county surplus declaration & fixed appraisal");
    remainingSteps.push("Complete DeKalb County GIS surplus purchase package");
    if (input.title_instrument !== "clear_title") {
      remainingSteps.push("Confirm deed chain & clear title insurance eligibility");
    }
    remainingSteps.push("Record deed & PT-61 with DeKalb Superior Court Clerk");
  } else if (isTaxDeed || input.title_instrument === "redemption") {
    if (input.title_instrument === "redemption") {
      remainingSteps.push(
        `Wait for statutory 12-month redemption window to expire${input.redemption_deadline ? ` (${input.redemption_deadline})` : ""}`,
      );
    }
    remainingSteps.push("Serve Notice of Foreclosure of Right of Redemption (O.C.G.A. § 48-4-45)");
    remainingSteps.push(
      "Quiet Title action (O.C.G.A. § 23-3-60) if insurable clear title is needed",
    );
    remainingSteps.push("Record final order/deed with DeKalb Superior Court Clerk");
  } else if (input.title_instrument === "lien") {
    remainingSteps.push("Verify delinquent tax/FiFa payoff with DeKalb Tax Commissioner");
    remainingSteps.push("Confirm whether direct owner purchase or post-sale path applies");
  } else {
    remainingSteps.push(
      "Verify parcel title chain & open liens via DeKalb Superior Court / GSCCCA",
    );
    remainingSteps.push("Record deed & PT-61 with DeKalb Superior Court Clerk");
  }

  const reason = isPrimeEstate
    ? input.readiness_bucket === "ready_now"
      ? "Deed obtainable at payment or immediate closing path"
      : "Deed obtainable within ~1–90 days after listed steps"
    : "Longer runway or unverified lead — not yet a Prime Estate";

  return { isPrimeEstate, reason, remainingSteps };
}

export interface InvestmentStep {
  id: string;
  title: string;
  amount: number | null;
  estimateNote: string;
  applicable: boolean;
}

export interface EquityBreakdownResult {
  steps: InvestmentStep[];
  totalMinimumInvestment: number | null;
  assessedValue: number | null;
  estimatedEquity: number | null;
  hasUnverifiedSteps: boolean;
}

/**
 * Computes Minimum Investment step-by-step and Estimated Equity
 * (county assessed/appraised value minus total minimum investment).
 * Never invents missing figures; marks unknowns as null (Unverified).
 */
export function computeEquityAndInvestment(input: {
  askingPrice: number | null | undefined;
  backTaxes: number | null | undefined;
  closingCosts: number | null | undefined;
  titleClearingCost?: number | null | undefined;
  assessedValue: number | null | undefined;
  titleInstrument: string;
}): EquityBreakdownResult {
  const cleanPos = (v: number | null | undefined): number | null =>
    v != null && Number.isFinite(v) && v > 0 ? v : null;

  const asking = cleanPos(input.askingPrice);
  const taxes = cleanPos(input.backTaxes);
  const closing = cleanPos(input.closingCosts);
  const titleClearing = cleanPos(input.titleClearingCost);
  const assessed = cleanPos(input.assessedValue);

  const baseCost = asking ?? taxes;
  const additionalTaxes = asking !== null ? taxes : null;
  const needsTitleClear = input.titleInstrument !== "clear_title";

  const steps: InvestmentStep[] = [
    {
      id: "purchase_or_payoff",
      title: asking !== null ? "Purchase Price (Estimate)" : "Tax Payoff / Base Cost (Estimate)",
      amount: baseCost,
      estimateNote:
        baseCost !== null
          ? "Estimate based on entered price or tax payoff; verify final figure before payment."
          : "Unverified — confirm asking price or tax payoff with DeKalb County.",
      applicable: true,
    },
    {
      id: "county_taxes_fees",
      title: "Estimated County Taxes, Fees & Interest",
      amount: additionalTaxes,
      estimateNote:
        "Estimate only — DeKalb County may add accrued taxes, statutory interest, or FiFa fees.",
      applicable: true,
    },
    {
      id: "recording_closing",
      title: "Recording & Closing Costs (Estimate)",
      amount: closing,
      estimateNote:
        "Estimate for DeKalb Superior Court recording fees, PT-61 filing, and closing settlement.",
      applicable: true,
    },
    {
      id: "title_clearing",
      title: "Quiet Title / Title-Clearing Cost (Estimate)",
      amount: needsTitleClear ? titleClearing : 0,
      estimateNote: needsTitleClear
        ? "Applicable for tax deeds, liens, or unverified title (barment / O.C.G.A. § 23-3-60 quiet title). Estimate only."
        : "Not applicable — clear title already indicated.",
      applicable: needsTitleClear,
    },
  ];

  const knownAmounts = steps
    .filter((s) => s.applicable && s.amount !== null)
    .map((s) => s.amount as number);

  const totalMinimumInvestment =
    baseCost !== null ? knownAmounts.reduce((sum, n) => sum + n, 0) : null;

  const estimatedEquity =
    assessed !== null && totalMinimumInvestment !== null ? assessed - totalMinimumInvestment : null;

  const hasUnverifiedSteps = steps.some((s) => s.applicable && s.amount === null);

  return {
    steps,
    totalMinimumInvestment,
    assessedValue: assessed,
    estimatedEquity,
    hasUnverifiedSteps,
  };
}

export const DRAFT_TEMPLATES = [
  {
    id: "land_bank_application" as const,
    label: "Land Bank Application Draft",
    description: "Direct non-auction acquisition proposal for DeKalb Regional Land Bank Authority.",
  },
  {
    id: "deed_transfer" as const,
    label: "Deed Transfer & PT-61 Checklist Draft",
    description: "Quitclaim/warranty deed transfer cover sheet and Georgia PT-61 e-filing steps.",
  },
  {
    id: "redemption_foreclosure_notice" as const,
    label: "Notice of Foreclosure of Right of Redemption",
    description:
      "Georgia O.C.G.A. § 48-4-45 barment notice draft outline for post-12-month tax deeds.",
  },
  {
    id: "quiet_title_outline" as const,
    label: "Quiet Title Petition Outline",
    description:
      "O.C.G.A. § 23-3-60 DeKalb Superior Court quiet title petition outline for attorney review.",
  },
  {
    id: "trust_llc_holding" as const,
    label: "Trust / LLC Title-Holding Outline",
    description: "Georgia land trust or LLC title-holding checklist and deed vesting outline.",
  },
  {
    id: "will_estate_checklist" as const,
    label: "Simple Will & Estate-Planning Checklist",
    description: "Legacy planning and Georgia real-estate estate consolidation checklist.",
  },
];

export type DraftTemplateId = (typeof DRAFT_TEMPLATES)[number]["id"];
