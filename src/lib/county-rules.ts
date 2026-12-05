export interface CountyOfficeContact {
  name: string;
  phone: string;
  url: string;
}

export interface CountyOpenRecordsOffice {
  officeKey: string;
  officeName: string;
  recipientEmail: string;
  phone: string;
  url: string;
  recordsScope: string;
}

export interface CountyAcquisitionRules {
  countyKey: string;
  countyLabel: string;
  state: string;
  redemptionLengthMonths: number;
  redemptionStatute: string;
  barmentNoticeStatute: string;
  surplusStatute: string;
  openRecordsStatute: string;
  openRecordsResponseBusinessDays: number;
  leftoverInventoryHolders: string[];
  taxOffice: CountyOfficeContact;
  surplusOffice: CountyOfficeContact;
  landBankOffice: CountyOfficeContact;
  openRecordsOffices: CountyOpenRecordsOffice[];
  liensRegistry: {
    name: string;
    url: string;
    flag: string;
  };
}

export const COUNTY_RULES_REGISTRY: Record<string, CountyAcquisitionRules> = {
  dekalb_ga: {
    countyKey: "dekalb_ga",
    countyLabel: "DeKalb County, GA",
    state: "GA",
    redemptionLengthMonths: 12,
    redemptionStatute: "O.C.G.A. § 48-4-40",
    barmentNoticeStatute: "O.C.G.A. § 48-4-45 (Notice of Foreclosure of Right to Redeem)",
    surplusStatute: "O.C.G.A. § 36-9-3",
    openRecordsStatute: "Georgia Open Records Act (O.C.G.A. § 50-18-70 et seq.)",
    openRecordsResponseBusinessDays: 3,
    leftoverInventoryHolders: ["DeKalb County", "DeKalb Regional Land Bank Authority (DRLBA)"],
    taxOffice: {
      name: "DeKalb County Tax Commissioner",
      phone: "(404) 298-4000",
      url: "https://dekalbtax.org/",
    },
    surplusOffice: {
      name: "DeKalb County GIS — Surplus & County-Owned Property",
      phone: "(404) 371-2257",
      url: "https://dekalbcountyga.gov/departments/gis/surplus-county-property",
    },
    landBankOffice: {
      name: "DeKalb Regional Land Bank Authority (DRLBA)",
      phone: "(404) 371-2041",
      url: "https://drlb.org/property-listings",
    },
    openRecordsOffices: [
      {
        officeKey: "dekalb_tax_commissioner",
        officeName: "DeKalb County Tax Commissioner",
        recipientEmail: "proptax@dekalbcountyga.gov",
        phone: "(404) 298-4000",
        url: "https://dekalbtax.org/",
        recordsScope:
          "post-auction tax-sale results, struck-off/leftover residential parcels, redemption deadlines, and tax payoff / FiFa amounts",
      },
      {
        officeKey: "dekalb_sheriff_tax_sale",
        officeName: "DeKalb County Sheriff — Tax Sale Office",
        recipientEmail: "openrecords@dekalbcountyga.gov",
        phone: "(404) 298-8111",
        url: "https://www.dekalbsheriff.org/",
        recordsScope:
          "tax-sale execution results, struck-off residential properties not returning to auction, sale dates, and opening/minimum bid or redemption figures",
      },
      {
        officeKey: "dekalb_drlba",
        officeName: "DeKalb Regional Land Bank Authority (DRLBA)",
        recipientEmail: "info@drlb.org",
        phone: "(404) 371-2041",
        url: "https://drlb.org/property-listings",
        recordsScope:
          "current residential property inventory available for direct acquisition, parcel IDs, addresses, and published disposition/minimum offer prices",
      },
      {
        officeKey: "dekalb_county_surplus",
        officeName: "DeKalb County Surplus & County-Owned Property",
        recipientEmail: "openrecords@dekalbcountyga.gov",
        phone: "(404) 371-2257",
        url: "https://dekalbcountyga.gov/departments/gis/surplus-county-property",
        recordsScope:
          "surplus and county-owned residential properties (O.C.G.A. § 36-9-3) held by DeKalb County with parcel IDs, addresses, and fixed or appraised disposition prices",
      },
    ],
    liensRegistry: {
      name: "GSCCCA (Paid Subscription Required)",
      url: "https://www.gsccca.org/",
      flag: "Check GSCCCA for other liens before buying",
    },
  },
};

export function resolveCountyKey(county?: string | null): string | null {
  const raw = (county ?? "").trim().toLowerCase();
  if (!raw) return null;
  if (raw in COUNTY_RULES_REGISTRY) return raw;
  const normalized = raw.replace(/county|georgia|\bga\b/g, "").replace(/[^a-z0-9]/g, "");
  for (const rule of Object.values(COUNTY_RULES_REGISTRY)) {
    const ruleNorm = rule.countyLabel
      .toLowerCase()
      .replace(/county|georgia|\bga\b/g, "")
      .replace(/[^a-z0-9]/g, "");
    if (normalized === ruleNorm || raw === rule.countyKey) {
      return rule.countyKey;
    }
  }
  return null;
}

export function getCountyRulesOrNull(county?: string | null): CountyAcquisitionRules | null {
  const key = resolveCountyKey(county);
  return key ? (COUNTY_RULES_REGISTRY[key] ?? null) : null;
}

export function getCountyRules(county?: string | null): CountyAcquisitionRules {
  const rules = getCountyRulesOrNull(county);
  if (!rules) {
    throw new Error(`Unsupported or unknown county: "${county ?? ""}".`);
  }
  return rules;
}

export function listConfiguredCounties(): CountyAcquisitionRules[] {
  return Object.values(COUNTY_RULES_REGISTRY);
}
