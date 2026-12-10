import { residualGaps } from "./reviewedTradeWindows";
import type { HistoryChartPoint, NonMissingValuationBreak } from "./types";
import type { ValuationTrendAdjustment, ValuationTrendProjection, ValuationTrendRequest } from "./valuationTrendPresentation";

export type ReviewedEdge = [from: string, to: string, connected: boolean];
export type ReviewedValuationCorrection = ValuationTrendAdjustment & { previousValue: number };
export type NationalTradeReview = {
  complexId: string; generationId: string; publicationVersion: number; snapshotDate: string; anchorKrw: number;
  adjustments: ValuationTrendAdjustment[]; edges: ReviewedEdge[];
  heldReasons?: Record<string, string>;
  corrections?: ReviewedValuationCorrection[];
};

/** A reviewed edge describes adjacent source-calendar dates, before week/month/year bucket selection. */
export function applyNationalTradeReview(request: ValuationTrendRequest, previous?: ValuationTrendProjection): ValuationTrendProjection | undefined {
  const history = request.history, review = history?.tradeTrendReview;
  if (!history || !review || request.basis !== "reference" || String(request.complexId) !== review.complexId ||
      request.generationId !== review.generationId || request.publicationVersion !== review.publicationVersion ||
      request.snapshotDate !== review.snapshotDate || request.anchorKrw !== review.anchorKrw) return previous;
  const gaps = previous?.remainingGaps ?? history.gaps;
  const rawEntries = previous?.periodEntries ?? history.periodEntries;
  const held = new Set(gaps.flatMap(gap => (gap.dates ?? []).map(day => day.date)));
  const additions = new Map(review.adjustments.map(point => [point.date, point]));
  if ([...additions.keys()].some(day => !held.has(day))) return previous;
  const points: HistoryChartPoint[] = [...(previous?.points ?? history.points)];
  const visibleCorrections = new Map<string, ReviewedValuationCorrection>();
  for (const correction of review.corrections ?? []) {
    const day = rawEntries.find(entry => entry.date === correction.date);
    // This date may fall inside a week or year represented by another period close.
    if (!day && !points.some(p => p.snapshotDate === correction.date)) continue;
    const original = points.find(p => p.snapshotDate === correction.date);
    if (correction.date >= review.snapshotDate || day?.status !== "confirmed" ||
        original?.sourceKey !== "estimate" || day.value !== correction.previousValue ||
        original.value !== correction.previousValue || held.has(correction.date) || additions.has(correction.date) ||
        visibleCorrections.has(correction.date) || !Number.isSafeInteger(correction.value) || correction.value <= 0) return previous;
    visibleCorrections.set(correction.date, correction);
  }
  const remainingGaps = gaps.flatMap(gap => residualGaps(gap, additions)).map(gap => {
    if (!review.heldReasons || !gap.dates?.some(day => review.heldReasons?.[day.date])) return gap;
    return { ...gap, dates: gap.dates.map(day => {
      const reason = review.heldReasons?.[day.date];
      return reason ? { ...day, reason } : day;
    }) };
  });
  const priorBreaks = previous?.nonMissingBreaks ?? history.nonMissingBreaks;
  const boundaries: NonMissingValuationBreak[] = priorBreaks.filter(b =>
    !review.edges.some(([from, to, joined]) => joined && from === b.fromDate && to === b.toDate));
  for (const [fromDate, toDate, joined] of review.edges) {
    if (!joined && !boundaries.some(b => b.fromDate === fromDate && b.toDate === toDate))
      boundaries.push({ fromDate, toDate, reason: "reconstruction" });
  }
  boundaries.sort((a,b) => a.fromDate.localeCompare(b.fromDate) || a.toDate.localeCompare(b.toDate));

  const periodEntries = rawEntries.map(entry => {
    const correction = visibleCorrections.get(entry.date);
    if (correction) return { date: entry.date, status: "adjusted" as const, value: correction.value };
    const addition = additions.get(entry.date);
    if (!addition || entry.value !== null) return entry;
    const label = (request.period === "yearly" ? entry.date.slice(0, 4) :
      request.period === "monthly" ? entry.date.slice(0, 7) : entry.date.slice(5)).replace("-", ".");
    points.push({ snapshotDate: entry.date, label, sourceKey: "estimate", value: addition.value });
    return { date: entry.date, status: "adjusted" as const, value: addition.value };
  });
  points.sort((a,b) => a.snapshotDate.localeCompare(b.snapshotDate));
  const projected = points.map((original, index) => {
    const correction = visibleCorrections.get(original.snapshotDate);
    const point = correction ? { ...original, value: correction.value } : original;
    if (!index) return point;
    const from = points[index - 1].snapshotDate, to = point.snapshotDate;
    const touched = review.edges.some(([a,b]) => a < to && b > from) ||
      review.adjustments.some(p => p.date >= from && p.date <= to);
    if (!touched) return point;
    const blocked = boundaries.some(b => b.fromDate < to && b.toDate > from) ||
      remainingGaps.some(g => g.first < to && g.last > from);
    return { ...point, breakBefore: blocked };
  });
  return { points: projected, periodEntries, remainingGaps, nonMissingBreaks: boundaries,
    adjustments: [...(previous?.adjustments ?? []), ...additions.values(), ...visibleCorrections.values()].sort((a,b) => a.date.localeCompare(b.date)) };
}
