import {
  getDaysUntilDeadline,
  isQualifyingPrimeEstate,
  type QualifyingCheckInput,
} from "@/lib/dekalb";
import type { CountyAcquisitionRules } from "@/lib/county-rules";

export function buildPostSaleRequestDraft(county: CountyAcquisitionRules) {
  return {
    subject: `Request for ${county.countyLabel} post-sale property tax list`,
    body: `Hello ${county.taxOffice.name},

Please provide the latest delinquent property tax post-sale list for ${county.countyLabel}, and any information your office provides about post-sale options.

When available, please include parcel IDs, addresses, sale dates, and recorded outcomes. A link to the county's list or a file in its existing format would be appreciated.

Thank you.`,
  };
}

export function getTrackedDeadline(
  property: QualifyingCheckInput & {
    redemption_status_source: string | null;
    tax_sale_source_url: string | null;
  },
  now: Date = new Date(),
): number | null {
  if (!property.redemption_status_source && !property.tax_sale_source_url) return null;
  const days = getDaysUntilDeadline(property.redemption_deadline, now);
  if (days === null || days < 1 || days > 365) return null;
  return isQualifyingPrimeEstate(property, now).qualifies ? days : null;
}
