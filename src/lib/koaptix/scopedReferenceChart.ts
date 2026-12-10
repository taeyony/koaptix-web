import type { ComplexChartRange } from "./types";
import { projectValuationTrend } from "./valuationTrendPresentation";

export function hasMonthlyReference(range: ComplexChartRange | undefined) {
  return range?.basis === "reference" && !!range.reviewedNationalAnchor && !!range.valuationHistory?.points.length;
}

export function projectScopedMonthlyReference(complexId: string, range: ComplexChartRange) {
  const anchor = range.reviewedNationalAnchor;
  if (!hasMonthlyReference(range) || !anchor) return;

  return projectValuationTrend({
    complexId, basis: range.basis, history: range.valuationHistory, period: "monthly",
    generationId: anchor.generationId, publicationVersion: anchor.publicationVersion,
    snapshotDate: anchor.snapshotDate, anchorKrw: anchor.marketCapKrw,
  });
}
