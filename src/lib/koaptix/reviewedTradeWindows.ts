import review from "./data/reviewed-chart-trades.json";
import type { ComplexValuationGap, HeldValuationDate, HistoryChartPoint, NonMissingValuationBreak } from "./types";
import type { ValuationTrendAdjustment, ValuationTrendProjection, ValuationTrendRequest } from "./valuationTrendPresentation";

type ReviewedSite = typeof review.sites[number];
type ReviewedPoint = ReviewedSite["windows"][number]["points"][number];
type Observation = { source: number; value: number; row: { complex_id: number | string | null } };

/** Only attest the two exact dated inputs inspected in the retained contract replay. */
export function matchesReviewedTradeInputs(date: string, observations: Observation[]) {
  if (observations.length !== 2) return false;
  const [reference, trade] = observations;
  if (reference.source !== 0 || trade.source !== 1 || String(reference.row.complex_id) !== String(trade.row.complex_id)) return false;
  const site = review.sites.find(site => site.complexId === String(reference.row.complex_id));
  return site?.windows.some(window => window.points.some(point => point.date === date &&
    point.alternatives?.[0] === reference.value && point.alternatives[1] === trade.value)) ?? false;
}

function calculate(point: ReviewedPoint, totalHouseholds: number): ValuationTrendAdjustment | undefined {
  const method = point.method;
  if (method !== "verified-trades" && method !== "two-trades" && method !== "same-day-tie") return;
  let value = 0, pricedHouseholds = 0, exceptions = 0;
  const areas = new Set<string>();
  for (const { area, homes, slots } of point.groups) {
    if (areas.has(area) || !Number.isSafeInteger(homes) || homes < 1) return;
    areas.add(area);
    if (slots.length !== 3) {
      if (method !== "two-trades" || slots.length !== 2) return;
      exceptions++;
    }
    let sum = 0;
    for (const [index, prices] of slots.entries()) {
      if (prices.length !== 1) {
        if (method !== "same-day-tie" || index !== 2 || prices.length !== 2) return;
        exceptions++;
      }
      if (prices.some(price => !Number.isSafeInteger(price) || price < 1)) return;
      sum += prices.reduce((a, b) => a + b, 0) / prices.length;
    }
    pricedHouseholds += homes;
    value += Math.round(sum / slots.length) * homes;
  }
  if (exceptions !== (method === "verified-trades" ? 0 : 1) || pricedHouseholds !== totalHouseholds ||
      !Number.isSafeInteger(value) || value !== point.value) return;
  return { date: point.date, value, method, pricedHouseholds, totalHouseholds, explanation: point.explanation };
}

function sameEndpoint(a?: { date: string; value: number } | null, b?: { date: string; value: number } | null) {
  return a?.date === b?.date && a?.value === b?.value;
}

export function residualGaps(gap: ComplexValuationGap, adjusted: Map<string, ValuationTrendAdjustment>): ComplexValuationGap[] {
  if (!gap.dates?.some(day => adjusted.has(day.date))) return [gap];
  const result: ComplexValuationGap[] = [];
  let pending: HeldValuationDate[] = [];
  let after = gap.after;
  const close = (before: string | null) => {
    if (!pending.length) return;
    const from = after === gap.after ? gap.comparison?.from : undefined;
    const to = before === gap.before ? gap.comparison?.to : undefined;
    result.push({ first: pending[0].date, last: pending[pending.length - 1].date, after, before, dates: pending,
      previousValues: from ? gap.previousValues : [], comparison: { status: "unverified", reason: "missing-endpoint", from, to } });
    pending = [];
  };
  for (const day of gap.dates) {
    if (adjusted.has(day.date)) {
      close(day.date);
      after = day.date;
    } else pending.push(day);
  }
  close(gap.before);
  return result;
}

export function projectReviewedTradeWindows(request: ValuationTrendRequest): ValuationTrendProjection | undefined {
  const { history, period } = request;
  if (!history || !Array.isArray(history.nonMissingBreaks) || request.basis !== "reference" ||
      request.generationId !== review.generationId || request.publicationVersion !== review.publicationVersion ||
      request.snapshotDate !== review.snapshotDate) return;
  const site = review.sites.find(site => site.complexId === String(request.complexId));
  if (!site || request.anchorKrw !== site.anchorKrw) return;
  const adjusted = new Map<string, ValuationTrendAdjustment>();
  const boundaries: NonMissingValuationBreak[] = [...history.nonMissingBreaks];
  for (const window of site.windows) {
    const matches = history.gaps.filter(gap => gap.first === window.first && gap.last === window.last);
    if (matches.length !== 1) continue;
    const gap = matches[0];
    if (gap.after !== (window.from?.date ?? null) || gap.before !== (window.to?.date ?? null) ||
        !sameEndpoint(gap.comparison?.from, window.from) || !sameEndpoint(gap.comparison?.to, window.to)) continue;
    // Both reviewed endpoints are visible in the weekly and monthly editions of these packets.
    if (period !== "yearly" && [window.from, window.to].some(endpoint => endpoint &&
        (!history.points.some(p => p.snapshotDate === endpoint.date && p.value === endpoint.value && p.sourceKey === "estimate") ||
         !history.periodEntries.some(e => e.date === endpoint.date && e.status === "confirmed" && e.value === endpoint.value)))) continue;
    const days = gap.dates ?? [];
    const values: ValuationTrendAdjustment[] = [];
    for (const point of window.points) {
      const day = days.find(day => day.date === point.date);
      if (!day || day.status !== point.status || day.reason !== point.reason ||
          day.previousEstimateKrw !== undefined || (point.status === "conflict" && !day.reviewedTradeInputs) ||
          history.points.some(p => p.snapshotDate === point.date)) break;
      if (period !== "yearly" && !history.periodEntries.some(e => e.date === point.date && e.status === day.status && e.value === null)) break;
      const result = calculate(point, site.totalHouseholds);
      if (!result) break;
      values.push(result);
    }
    if (!values.length || values.length !== window.points.length) continue;
    for (const value of values) adjusted.set(value.date, value);
    if (window.from && !window.joinLeft && days[0]?.date === values[0].date)
      boundaries.push({ fromDate: window.from.date, toDate: values[0].date, reason: "reconstruction" });
    const last = values[values.length - 1].date;
    if (window.to && !window.joinRight && days[days.length - 1]?.date === last)
      boundaries.push({ fromDate: last, toDate: window.to.date, reason: "reconstruction" });
  }
  if (!adjusted.size) return;
  const remainingGaps = history.gaps.flatMap(gap => residualGaps(gap, adjusted));
  const periodEntries = history.periodEntries.map(entry => {
    const adjustment = adjusted.get(entry.date);
    return adjustment ? { date: entry.date, status: "adjusted" as const, value: adjustment.value } : entry;
  });
  const points: HistoryChartPoint[] = [...history.points];
  for (const entry of periodEntries) {
    if (entry.status !== "adjusted") continue;
    const label = period === "yearly" ? entry.date.slice(0, 4) :
      (period === "monthly" ? entry.date.slice(0, 7) : entry.date.slice(5)).replace("-", ".");
    points.push({ snapshotDate: entry.date, label, value: entry.value, sourceKey: "estimate" });
  }
  points.sort((a, b) => a.snapshotDate.localeCompare(b.snapshotDate));
  const projected = points.map((point, index) => {
    if (!index) return point;
    const start = points[index - 1].snapshotDate, end = point.snapshotDate;
    const crossesReview = [...adjusted.keys()].some(date => date >= start && date <= end);
    if (!crossesReview) return point;
    const blocked = boundaries.some(b => b.toDate > start && b.fromDate < end) ||
      remainingGaps.some(gap => gap.last > start && gap.first < end);
    return { ...point, breakBefore: blocked };
  });
  return { points: projected, periodEntries, adjustments: [...adjusted.values()], remainingGaps, nonMissingBreaks: boundaries };
}
