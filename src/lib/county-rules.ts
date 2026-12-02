export interface CountyOfficeContact {
  name: string;
  phone: string;
  url: string;
}

export interface CountyAcquisitionRules {
  countyKey: string;
  countyLabel: string;
  state: string;
  redemptionLengthMonths: number;
  redemptionStatute: string;
  barmentNoticeStatute: string;
  surplusStatute: string;
  leftoverInventoryHolders: string[];
  taxOffice: CountyOfficeContact;
  surplusOffice: CountyOfficeContact;
  landBankOffice: CountyOfficeContact;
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
    liensRegistry: {
      name: "GSCCCA (Paid Subscription Required)",
      url: "https://www.gsccca.org/",
      flag: "Check GSCCCA for other liens before buying",
    },
  },
};

export function getCountyRules(county?: string | null): CountyAcquisitionRules {
  const normalized = (county ?? "").toLowerCase();
  if (normalized.includes("dekalb")) {
    return COUNTY_RULES_REGISTRY["dekalb_ga"]!;
  }
  return COUNTY_RULES_REGISTRY["dekalb_ga"]!;
}
