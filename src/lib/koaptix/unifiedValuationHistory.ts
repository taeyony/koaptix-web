import { describeComplexHistory } from "./complexHistoryCoverage";
import { getWeekBucket, hasComplexHistoryBoundary, mapComplexChartHistoryRows } from "./mappers";
import type {
  ComplexChartPeriod, ComplexValuationGap, ComplexValuationScope, DbComplexChartHistoryRow,
  HeldValuationDate, HistoryChartPoint, NonMissingValuationBreak, ValuationCalendarEntry, ValuationEndpoint,
} from "./types";
import type { VerifiedValuationRestoration } from "./verifiedValuationRestoration";
import { matchesReviewedTradeInputs } from "./reviewedTradeWindows";

type Request = {
  /** Dated inputs validated for the same complex and publication, before period selection. */
  sources: readonly (readonly DbComplexChartHistoryRow[])[];
  period: ComplexChartPeriod;
  maxPoints: number;
  gaps?: readonly ComplexValuationGap[];
  scopes?: readonly ComplexValuationScope[];
  tradeHouseholds?: number;
  restoration?: VerifiedValuationRestoration;
};

export type UnifiedValuationHistory = {
  tradeTrendReview?: import("./nationalTradeTrend").NationalTradeReview;
  points: HistoryChartPoint[];
  periodEntries: ValuationCalendarEntry[];
  latestEntry: ValuationCalendarEntry | null;
  calendarFrom: string | null;
  calendarTo: string | null;
  gaps: ComplexValuationGap[];
  nonMissingBreaks: NonMissingValuationBreak[];
  conflicts: string[];
  periodConflicts: string[];
  availableFrom: string | null;
  availableTo: string | null;
  recentObservations: { snapshotDate: string; value: number }[];
  continuousMonthEnds: boolean;
};

type Observation = { source: number; row: DbComplexChartHistoryRow; value: number };
type Day = {
  date: string;
  observations: Observation[];
  held?: HeldValuationDate;
};

const sourceNames = ["reference", "trades", "update"] as const;

function periodKey(date: string, period: ComplexChartPeriod) {
  return period === "weekly" ? getWeekBucket(date) : date.slice(0, period === "monthly" ? 7 : 4);
}

function monthEnd(date: string) {
  return new Date(Date.parse(date + "T00:00:00Z") + 86_400_000).getUTCDate() === 1;
}

/** Only an existing continuous source can support a line between two consecutive accepted dates. */
function shareContinuousSource(previous: Day, next: Day) {
  return next.observations.some(current =>
    previous.observations.some(prior => prior.source === current.source && !hasComplexHistoryBoundary(prior.row, current.row)),
  );
}

function sameVerifiedBasis(from: ValuationEndpoint, to: ValuationEndpoint, restoration?: VerifiedValuationRestoration) {
  const left = restoration?.bases.get(from.date), right = restoration?.bases.get(to.date);
  return !!left && !!right && left.capKrw === from.value && right.capKrw === to.value &&
    left.scopeKey === right.scopeKey && left.priceMethod === right.priceMethod;
}

function compareEndpoints(from?: ValuationEndpoint, to?: ValuationEndpoint, restoration?: VerifiedValuationRestoration): ComplexValuationGap["comparison"] {
  if (from && to && sameVerifiedBasis(from, to, restoration)) {
    return { status: "comparable", from, to, changeKrw: to.value - from.value };
  }
  return { status: "unverified", from, to, reason: from && to ? "scope-or-method" : "missing-endpoint" };
}

export function buildUnifiedValuationHistory({ sources, period, maxPoints, gaps = [], scopes = [], tradeHouseholds, restoration }: Request): UnifiedValuationHistory {
  const calendar = new Map<string, Day>();
  function day(date: string) {
    let entry = calendar.get(date);
    if (!entry) {
      entry = { date, observations: [] };
      calendar.set(date, entry);
    }
    return entry;
  }

  sources.forEach((rows, source) => {
    for (const row of rows) {
      const entry = day(row.snapshot_date);
      const value = Number(row.market_cap_krw);
      if (Number.isSafeInteger(value) && value > 0) entry.observations.push({ source, row, value });
    }
  });
  for (const gap of gaps) {
    if (gap.dates?.length) {
      for (const info of gap.dates) day(info.date).held = info;
    } else {
      day(gap.first);
      day(gap.last);
      for (const entry of calendar.values()) {
        if (gap.first <= entry.date && entry.date <= gap.last && entry.observations.length === 0) {
          entry.held = { date: entry.date };
        }
      }
    }
  }
  const scopeByDate = new Map<string, ComplexValuationScope>();
  for (const scope of scopes) {
    for (const date of scope.dates) scopeByDate.set(date, scope);
  }

  const rows: DbComplexChartHistoryRow[] = [];
  const allGaps: ComplexValuationGap[] = [];
  const nonMissingBreaks: NonMissingValuationBreak[] = [];
  const conflicts = new Set<string>();
  const lastPerPeriod = new Map<string, ValuationCalendarEntry>();
  let latestEntry: ValuationCalendarEntry | null = null;
  let previousDay: Day | undefined;
  let previousWasRecalculated = false;
  let previousValue: NonNullable<ComplexValuationGap["previousValues"]>[number] | undefined;
  let lastAccepted: ValuationEndpoint | undefined;
  let openGap: ComplexValuationGap | undefined;

  for (const entry of [...calendar.values()].sort((a, b) => a.date.localeCompare(b.date))) {
    const { date, observations } = entry;
    const slot = entry.held || observations.length > 0 || monthEnd(date);
    if (!slot) continue; // A null observation on a partial start marker is outside the valuation calendar.
    const scope = scopeByDate.get(date);
    const datedHold = restoration?.holds.get(date);
    // Restoration fills a supplied empty slot. Revising a priced row requires separate exact-date proof.
    const reviewed = observations.length === 0 && !datedHold ? restoration?.points.get(date) : undefined;
    const recovered = reviewed && (!scope || scope.households === reviewed.totalHouseholds) ? reviewed : undefined;
    const distinct = new Set(observations.map(point => point.value));
    const scopeConflict = scope && tradeHouseholds != null && scope.households !== tradeHouseholds &&
      observations.some(point => point.source === 1);
    const conflict = distinct.size > 1 || !!scopeConflict;
    const rawValue = observations[0]?.value;
    const revisions = restoration?.revisions;
    const exactReference = revisions && observations.length === 1 && !entry.held && !datedHold &&
      observations[0].source === 0 && observations[0].row.sourceKey === revisions.referenceSourceKey &&
      String(observations[0].row.complex_id) === revisions.complexId;
    const reviewedCorrection = exactReference ? revisions.corrections.get(date) : undefined;
    const correction = reviewedCorrection && reviewedCorrection.previousCapKrw === rawValue &&
      (!scope || scope.households === reviewedCorrection.totalHouseholds) ? reviewedCorrection : undefined;
    const disputed = exactReference ? revisions.pending.get(date) : undefined;
    const pendingCorrection = disputed && disputed.previousCapKrw === rawValue ? disputed : undefined;
    const recalculated = recovered ?? correction;
    const value = recalculated?.capKrw ?? (!conflict && !entry.held && !pendingCorrection && rawValue !== undefined ? rawValue : null);
    if (conflict) conflicts.add(date);
    const held = entry.held?.reason || entry.held?.status === "held" || datedHold || pendingCorrection;
    const status = conflict ? "conflict" : held ? "held" : "unrecorded";
    latestEntry = value === null ? { date, status, value } : {
      date, status: "confirmed", value,
      ...(recovered ? { reconstruction: { pricedHouseholds: recovered.pricedHouseholds, totalHouseholds: recovered.totalHouseholds } } : {}),
      ...(correction ? { correction: { pricedHouseholds: correction.pricedHouseholds, totalHouseholds: correction.totalHouseholds } } : {}),
    };
    lastPerPeriod.set(periodKey(date, period), latestEntry);

    let connected = false;
    if (value !== null && previousDay && lastAccepted && scopeByDate.get(previousDay.date) === scope) {
      connected = !recalculated && !previousWasRecalculated && shareContinuousSource(previousDay, entry);
      if (recalculated || previousWasRecalculated) {
        // The calendar is consecutive here. Do not infer a line over omitted months.
        const nextMonthEnd = new Date(Date.parse(previousDay.date + "T00:00:00Z"));
        nextMonthEnd.setUTCMonth(nextMonthEnd.getUTCMonth() + 2, 0);
        connected = !observations.some(point => point.row.breakBefore) && monthEnd(previousDay.date) &&
          nextMonthEnd.toISOString().slice(0, 10) === date && sameVerifiedBasis(lastAccepted, { date, value }, restoration);
      }
    }
    if (value !== null && previousDay && !connected) {
      const reason = scopeByDate.get(previousDay.date) !== scope ? "scope" :
        recalculated || previousWasRecalculated ? "reconstruction" : "source";
      nonMissingBreaks.push({ fromDate: previousDay.date, toDate: date, reason });
    }
    rows.push({ complex_id: null, rank_all: null, snapshot_date: date, market_cap_krw: value,
      sourceKey: "estimate", breakBefore: value !== null && !!lastAccepted && !connected });

    if (value === null) {
      previousDay = undefined;
      if (!openGap) {
        openGap = { after: lastAccepted?.date ?? null, before: null, first: date, last: date,
          previousValues: previousValue ? [previousValue] : [], dates: [] };
        allGaps.push(openGap);
      }
      openGap.last = date;
      const reason = conflict ? "자료마다 계산 금액이나 대상 세대가 달라 이 날짜의 시가총액을 확인하고 있어요." :
        pendingCorrection?.publicReason ?? datedHold?.publicReason ?? entry.held?.reason ?? "이 날짜의 시가총액 계산 기록을 확인할 수 없어요.";
      openGap.dates!.push({ ...entry.held, date, status, reason,
        ...(conflict && !scopeConflict && matchesReviewedTradeInputs(date, observations) ? { reviewedTradeInputs: true as const } : {}),
        ...(pendingCorrection ? { previousEstimateKrw: pendingCorrection.previousCapKrw } : {}) });
    } else {
      if (openGap) {
        openGap.before = date;
        const sameScope = lastAccepted && scopeByDate.get(lastAccepted.date) === scope;
        openGap.comparison = compareEndpoints(lastAccepted, { date, value }, sameScope ? restoration : undefined);
      }
      openGap = undefined;
      lastAccepted = { date, value };
      previousDay = entry;
      previousWasRecalculated = !!recalculated;
      previousValue = { value, series: recalculated ? "update" : sourceNames[observations[0].source],
        ...(scope ? { scope: `${scope.label} · ${scope.households.toLocaleString("ko-KR")}세대` } : {}) };
    }
  }
  if (openGap) openGap.comparison = compareEndpoints(lastAccepted, undefined, restoration);

  // A period belongs to its final supplied slot, including unconfirmed dates. Never backfill with an older observation.
  const periodEntries = maxPoints > 0 ? [...lastPerPeriod.values()].slice(-maxPoints) : [];
  const visibleDates = new Set(periodEntries.filter(entry => entry.status === "confirmed").map(entry => entry.date));
  const points = mapComplexChartHistoryRows(rows, { mode: period, maxPoints })
    .filter(point => visibleDates.has(point.snapshotDate));
  const { recentObservations, continuousMonthEnds } = describeComplexHistory(rows, true);
  return {
    points, periodEntries, latestEntry, calendarFrom: rows[0]?.snapshot_date ?? null, calendarTo: latestEntry?.date ?? null,
    gaps: allGaps, nonMissingBreaks, conflicts: [...conflicts],
    periodConflicts: periodEntries.filter(entry => entry.status === "conflict").map(entry => entry.date),
    availableFrom: rows.find(row => row.market_cap_krw !== null)?.snapshot_date ?? null,
    availableTo: lastAccepted?.date ?? null, recentObservations, continuousMonthEnds,
  };
}

