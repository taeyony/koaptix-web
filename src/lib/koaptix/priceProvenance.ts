export const RENT_ESTIMATE = "임대 세대 배분 추정 포함";
export type PriceProvenance = {
  valuationSource?: "OFFICIAL" | "LIMITED_H4" | null;
  priceLabels?: string[] | null;
};

export function readPriceProvenance(row: object): Required<PriceProvenance> {
  const fields = row as Record<string, unknown>;
  const source = fields.valuation_source;
  const labels = fields.price_labels;
  if (source == null && labels == null) return { valuationSource: null, priceLabels: null };
  if ((source !== "OFFICIAL" && source !== "LIMITED_H4") || !Array.isArray(labels) ||
      labels.some(label => typeof label !== "string" || !label.trim()) ||
      new Set(labels).size !== labels.length || labels.includes(RENT_ESTIMATE) !== (source === "LIMITED_H4")) {
    throw new Error("Inconsistent published price provenance");
  }
  return { valuationSource: source, priceLabels: labels.slice() };
}

export type MapPeak = PriceProvenance & { id: string; name: string; amount: number; rank: number | null };

