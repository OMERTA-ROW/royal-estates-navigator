export type ReadinessBucket = "ready_now" | "1_90_days" | "91_365_days" | "unverified";
export type TitleInstrument = "clear_title" | "deed" | "lien" | "redemption" | "unverified";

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
