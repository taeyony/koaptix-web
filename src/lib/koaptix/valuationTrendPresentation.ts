import type { ComplexChartPeriod, ComplexChartRange, ComplexValuationGap, HistoryChartPoint, ValuationCalendarEntry } from "./types";
import type { UnifiedValuationHistory } from "./unifiedValuationHistory";
import { projectReviewedTradeWindows } from "./reviewedTradeWindows";
import { applyNationalTradeReview } from "./nationalTradeTrend";

export type ValuationTrendAdjustment = {
  date: string; value: number; method: "same-day-tie" | "two-trades" | "verified-trades" | "third_day_inclusive_avg_12m";
  pricedHouseholds: number; totalHouseholds: number; explanation: string; scopeNote?: string;
  previousValue?: number;
};
export type TrendCalendarEntry = ValuationCalendarEntry | { date: string; status: "adjusted"; value: number };
export type ValuationTrendProjection = {
  points: HistoryChartPoint[]; periodEntries: TrendCalendarEntry[];
  adjustments: ValuationTrendAdjustment[]; remainingGaps: ComplexValuationGap[];
  nonMissingBreaks?: UnifiedValuationHistory["nonMissingBreaks"];
};

export type ValuationTrendRequest = {
  complexId?: number | string | null; basis?: ComplexChartRange["basis"]; period: ComplexChartPeriod;
  history?: UnifiedValuationHistory | null; generationId?: string | null; publicationVersion?: number | null;
  snapshotDate?: string | null; anchorKrw?: number | null;
};
type PriceGroup = {
  area: number; homes: number;
  // An ordinary slot has one price. A tie shares the last slot equally before the unit price is rounded.
  slots: number[][];
};
type Review = {
  date: string; method: ValuationTrendAdjustment["method"]; expected: number;
  from: [string, number]; to: [string, number]; previousEstimate?: number; rawReason: string;
  groups: PriceGroup[]; explanation: string; scopeNote?: string;
};
// Digest of trend-estimates.json, the retained contract-level replay behind the compact price slots below.
const evidenceSha256 = "16a0315bc7a5e932a5036deded97db6e2b3e0c7d0bd006e6d14885ea647bc47e";

const packet = {
  version: 1, complexId: "2765", generationId: "733d03e6-e029-449b-a748-26c4b032df05",
  publicationVersion: 2, snapshotDate: "2026-08-31", anchorKrw: 4_124_976_666_069, totalHouseholds: 2603,
  // Both review dates use exactly these groups. July's confirmed amount also covers 119.63㎡ (68 households).
  scope: [[59.99, 530], [84.99, 1086], [128.81, 775], [152.1, 144]],
};
const reviews: Review[] = [
  {
    date: "2025-03-31", method: "same-day-tie", expected: 3_415_463_333_558, previousEstimate: 3_363_450_000_797,
    from: ["2025-02-28", 3_433_423_333_075], to: ["2025-04-30", 3_426_350_333_825],
    rawReason: "3월 19일 같은 면적에서 서로 다른 가격의 거래가 2건 있었어요. 어느 거래를 계산에 넣어야 하는지 확인할 수 없어 이달 시총을 비워 뒀어요.",
    explanation: "59.99㎡의 최근 세 번째 거래일에 두 건이 있어 두 가격의 평균을 세 번째 거래 가격으로 사용했어요.",
    groups: [
      { area: 59.99, homes: 530, slots: [[1170000000], [1070000000], [1115000000, 1150000000]] },
      { area: 84.99, homes: 1086, slots: [[1335000000], [1360000000], [1340000000]] },
      { area: 128.81, homes: 775, slots: [[1480000000], [1405000000], [1480000000]] },
      { area: 152.1, homes: 144, slots: [[1625000000], [1595000000], [1600000000]] },
    ],
  },
  {
    date: "2026-06-30", method: "two-trades", expected: 3_850_268_333_777,
    from: ["2026-05-31", 3_937_988_333_367], to: ["2026-07-31", 4_106_439_999_798],
    rawReason: "152.1㎡의 최근 12개월 유효 거래가 2건입니다. 가격을 확인한 2,459세대는 전체 2,603세대의 94.47%로, 시총 산출 기준인 95%에 미달합니다.",
    explanation: "정규 기준으로 가격을 확인한 세대는 2,459세대(94.47%)예요. 추세선은 5월과 같은 면적 구성을 유지하고 152.1㎡는 최근 12개월 거래 두 건의 평균을 사용했어요.",
    scopeNote: "6월 보정값은 2,535세대 기준이에요. 7월에는 119.63㎡ 68세대가 더 포함돼 2,603세대가 됐어요. 두 달의 차이에는 가격과 세대 범위 변화가 함께 들어 있어요.",
    groups: [
      { area: 59.99, homes: 530, slots: [[1350000000], [1400000000], [1400000000]] },
      { area: 84.99, homes: 1086, slots: [[1600000000], [1390000000], [1530000000]] },
      { area: 128.81, homes: 775, slots: [[1680000000], [1695000000], [1400000000]] },
      { area: 152.1, homes: 144, slots: [[1735000000], [1700000000]] },
    ],
  },
];
export const valuationTrendEvidence = { ...packet, evidenceSha256, reviews } as const;

function calculatedAdjustment(review: Review): ValuationTrendAdjustment | undefined {
  let value = 0, pricedHouseholds = 0, exceptions = 0;
  if (review.groups.length !== packet.scope.length) return;
  for (const [index, group] of review.groups.entries()) {
    const [area, homes] = packet.scope[index];
    if (group.area !== area || group.homes !== homes) return;
    const tied = group.slots.some(slot => slot.length > 1);
    if (tied || group.slots.length !== 3) {
      if (review.method === "same-day-tie" ? group.slots.length !== 3 || group.slots[2].length !== 2 :
          group.slots.length !== 2 || tied) return;
      exceptions++;
    }
    let sum = 0;
    for (const [i, slot] of group.slots.entries()) {
      if (slot.length !== (tied && i === 2 ? 2 : 1) || slot.some(n => !Number.isSafeInteger(n) || n <= 0)) return;
      sum += slot.reduce((a, b) => a + b, 0) / slot.length;
    }
    value += Math.round(sum / group.slots.length) * homes;
    pricedHouseholds += homes;
  }
  if (exceptions !== 1 || !Number.isSafeInteger(value) || value !== review.expected) return;
  return { date: review.date, value, method: review.method, pricedHouseholds, totalHouseholds: packet.totalHouseholds,
    explanation: review.explanation, ...(review.scopeNote ? { scopeNote: review.scopeNote } : {}) };
}

function matchesGap(review: Review, gap: ComplexValuationGap, history: UnifiedValuationHistory, period: ComplexChartPeriod) {
  const day = gap.dates?.[0], from = gap.comparison?.from, to = gap.comparison?.to;
  if (gap.first !== review.date || gap.last !== review.date || gap.dates?.length !== 1 || day?.date !== review.date ||
      day.status !== "held" || day.reason !== review.rawReason || day.previousEstimateKrw !== review.previousEstimate ||
      gap.after !== review.from[0] || from?.date !== gap.after || from.value !== review.from[1] ||
      gap.before !== review.to[0] || to?.date !== gap.before || to.value !== review.to[1] ||
      gap.comparison?.status !== (review.method === "same-day-tie" ? "comparable" : "unverified") ||
      history.conflicts.includes(review.date) || history.points.some(p => p.snapshotDate === review.date)) return false;
  if (history.nonMissingBreaks.some(b => b.toDate > from.date && b.fromDate < to.date)) return false;
  if (period === "yearly") return history.periodEntries.some(entry => entry.date.slice(0, 4) === review.date.slice(0, 4));
  const state = history.periodEntries.find(entry => entry.date === review.date);
  return state?.status === "held" && state.value === null && [from, to].every(endpoint =>
    history.points.some(point => point.snapshotDate === endpoint.date && point.value === endpoint.value &&
      point.sourceKey === "estimate" && (endpoint !== to || point.breakBefore === true)));
}

/** This projection belongs to the reference chart. It never changes stored observations, rankings or deltas. */
export function projectValuationTrend(request: ValuationTrendRequest): ValuationTrendProjection | undefined {
  const previous = projectPreviouslyReviewedTrend(request);
  return request.history?.tradeTrendReview ? applyNationalTradeReview(request, previous) : previous;
}

function projectPreviouslyReviewedTrend(request: ValuationTrendRequest): ValuationTrendProjection | undefined {
  const { complexId, basis, period, history, generationId, publicationVersion, snapshotDate, anchorKrw } = request;
  if (String(complexId) !== packet.complexId) return projectReviewedTradeWindows(request);
  if (basis !== "reference" || !history || String(complexId) !== packet.complexId || generationId !== packet.generationId ||
      publicationVersion !== packet.publicationVersion || snapshotDate !== packet.snapshotDate || anchorKrw !== packet.anchorKrw ||
      !Array.isArray(history.nonMissingBreaks)) return;
  const adjustments = new Map<string, ValuationTrendAdjustment>();
  for (const review of reviews) {
    const covering = history.gaps.filter(gap => gap.first <= review.date && review.date <= gap.last);
    const adjusted = covering.length === 1 && matchesGap(review, covering[0], history, period) ? calculatedAdjustment(review) : undefined;
    if (adjusted) adjustments.set(review.date, adjusted);
  }
  if (!adjustments.size) return;
  const remainingGaps = history.gaps.filter(gap => !adjustments.has(gap.first));
  const periodEntries = history.periodEntries.map(entry => {
    const adjusted = adjustments.get(entry.date);
    return adjusted ? { date: entry.date, status: "adjusted" as const, value: adjusted.value } : entry;
  });
  const points = history.points.map((point, index) => {
    const previous = history.points[index - 1];
    if (!previous || !point.breakBefore || previous.sourceKey !== point.sourceKey || previous.segmentKey !== point.segmentKey) return point;
    const start = previous.snapshotDate, end = point.snapshotDate;
    const crossed = history.gaps.filter(gap => gap.first > start && gap.last < end);
    const separate = history.nonMissingBreaks.some(b => b.toDate > start && b.fromDate < end);
    if (!crossed.length || separate || crossed.some(gap => !adjustments.has(gap.first))) return point;
    const { breakBefore: _break, ...connected } = point;
    return connected;
  });
  for (const entry of periodEntries) {
    if (entry.status === "adjusted") {
      const label = (period === "monthly" ? entry.date.slice(0, 7) : entry.date.slice(5)).replace("-", ".");
      points.push({ snapshotDate: entry.date, label, value: entry.value, sourceKey: "estimate" });
    }
  }
  points.sort((a, b) => a.snapshotDate.localeCompare(b.snapshotDate));
  return { points, periodEntries, adjustments: [...adjustments.values()], remainingGaps };
}
