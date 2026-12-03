import { computeDiscountScore } from "@/lib/dekalb";

export function supportedDiscount(input: {
  asking_price: number | null;
  back_taxes: number | null;
  assessed_value: number | null;
  price_status?: string | null;
  price_source_url?: string | null;
  source_url?: string | null;
}) {
  if (!input.source_url?.startsWith("https://")) return null;
  const askingSupported =
    input.price_status === "owner_entered" ||
    (input.price_status === "verified" && input.price_source_url?.startsWith("https://"));
  const score = computeDiscountScore({
    askingPrice: askingSupported ? input.asking_price : null,
    backTaxes: input.asking_price === null ? input.back_taxes : null,
    assessedValue: input.assessed_value,
  });
  return score.discountPct === null ? null : score;
}
