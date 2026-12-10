import updates from "./data/complex-reference-updates.json";
import { KOAPTIX_OFFICIAL_BASE_DATE } from "../../types/koaptix";
import { referenceChartWindow } from "./historyChartCalendar";
import { describeComplexHistory } from "./complexHistoryCoverage";
import { describeValuationGaps } from "./complexValuationGaps";
import type { ComplexHistoryReferenceAnchor, ComplexHistoryReferenceSource } from "./complexHistoryReference";
import { applyValuationScopes, mapComplexChartHistoryRows } from "./mappers";
import { getVerifiedTradeRecord } from "./verifiedTradeHistory";
import type { ComplexChartPeriod, ComplexValuationScope, DbComplexChartHistoryRow } from "./types";

type ReferenceRecord = {
  partialDates: string[];
  segments: { date: string; valueKrw: number }[][];
  valuationScopes?: ComplexValuationScope[];
};

const records: Readonly<Record<string, ReferenceRecord | undefined>> = updates.complexes;
// Shared last covered day of the packaged reference edition, independent of any one complex.
export function getReferenceComparisonWindow(period: ComplexChartPeriod) {
  return referenceChartWindow(KOAPTIX_OFFICIAL_BASE_DATE, updates.sourceCutoff, period);
}

export function getReferenceGapDetails(id: string, source: ComplexHistoryReferenceSource,
  refRows: DbComplexChartHistoryRow[], anchor: ComplexHistoryReferenceAnchor | undefined,
  includeUpdate: boolean, scopes: readonly ComplexValuationScope[] = []) {
  if (!anchor || anchor.generationId !== source.generationId || anchor.publicationVersion !== source.publicationVersion ||
      anchor.snapshotDate !== source.snapshotDate || anchor.marketCapKrw == null ||
      !Number.isSafeInteger(anchor.marketCapKrw) || anchor.marketCapKrw <= 0) return;
  const history = refRows.length ? refRows : [
    { complex_id: id, snapshot_date: anchor.snapshotDate, market_cap_krw: anchor.marketCapKrw, rank_all: null },
  ];
  const trades = refRows.length ? getVerifiedTradeRecord(id, source, anchor.marketCapKrw) : undefined;
  return describeValuationGaps(id, source, history, trades?.monthEnds ?? [],
    includeUpdate ? records[id]?.segments.flat() ?? [] : [], scopes, !refRows.length, trades?.households);
}

export function hasComplexReferenceUpdate(id: string) {
  const record = Object.hasOwn(records, id) ? records[id] : undefined;
  return !!record && (!record.valuationScopes?.length || (record.segments.at(-1)?.at(-1)?.date ?? "") > updates.publicationDate);
}

/** The August scope can be documented even when no later value qualified. */
export function getPublishedAnchorScope(id: string, anchor: ComplexHistoryReferenceAnchor | undefined, referenceRows: DbComplexChartHistoryRow[] = [], source?: ComplexHistoryReferenceSource) {
  const record = records[id];
  const scope = record?.valuationScopes?.[0];
  if (!anchor || !scope || !scope.label.trim() || !Number.isSafeInteger(scope.households) || scope.households <= 0 ||
      anchor.snapshotDate !== updates.publicationDate || anchor.generationId !== updates.generationId ||
      anchor.publicationVersion !== updates.publicationVersion || !scope.dates.includes(anchor.snapshotDate) ||
      record.valuationScopes?.length !== 1 || record.segments.length !== 1 || record.segments[0].length !== 1 ||
      record.segments[0][0].date !== anchor.snapshotDate || record.segments[0][0].valueKrw !== anchor.marketCapKrw) return;
  const known = new Set([anchor.snapshotDate, ...referenceRows.filter(row => Number(row.market_cap_krw) > 0).map(row => row.snapshot_date)]);
  const recovered = source && getVerifiedTradeRecord(id, source, anchor.marketCapKrw);
  if (recovered?.households === scope.households) {
    for (const point of recovered.monthEnds) if (point.value > 0) known.add(point.snapshotDate);
  }
  if (new Set(scope.dates).size !== scope.dates.length || scope.dates.some(date => !known.has(date))) return;
  return scope;
}

/** A verified August publication can anchor later observations independently of the older reconstruction. */
export function getUpdateFromPublicAnchor(
  id: string, source: ComplexHistoryReferenceSource, anchor: ComplexHistoryReferenceAnchor | undefined,
  period: ComplexChartPeriod,
) {
  if (!anchor || anchor.snapshotDate !== source.snapshotDate || anchor.generationId !== source.generationId ||
      anchor.publicationVersion !== source.publicationVersion || !Number.isSafeInteger(anchor.marketCapKrw)) return;
  const row = { complex_id: id, snapshot_date: anchor.snapshotDate, market_cap_krw: anchor.marketCapKrw, rank_all: null };
  const result = getComplexReferenceUpdate(id, source, [row], period);
  if (result && result.referenceUpdate.calculationDate > anchor.snapshotDate) return result;
}

/** The public rank and its historical values have their own publication date. */
export function getComplexReferenceUpdate(
  id: string,
  source: ComplexHistoryReferenceSource,
  referenceRows: readonly DbComplexChartHistoryRow[],
  period: ComplexChartPeriod,
) {
  const record = Object.hasOwn(records, id) ? records[id] : undefined;
  if (!record || source.snapshotDate !== updates.publicationDate ||
      source.generationId !== updates.generationId || source.publicationVersion !== updates.publicationVersion) return;
  if (record.valuationScopes?.length && !hasComplexReferenceUpdate(id)) return;

  const scopeByDate = new Map<string, number>();
  for (const [index, scope] of (record.valuationScopes ?? []).entries()) {
    if (!scope.label.trim() || !Number.isSafeInteger(scope.households) || scope.households <= 0 || !scope.dates.length) return;
    for (const date of scope.dates) {
      if (scopeByDate.has(date)) return;
      scopeByDate.set(date, index);
    }
  }
  const observations = record.segments.flatMap((segment, index) => segment.map(point => ({
    complex_id: id, snapshot_date: point.date, market_cap_krw: point.valueKrw,
    rank_all: null, segmentKey: String(index),
  })));
  const anchor = observations.find(row => row.snapshot_date === source.snapshotDate);
  const publicRow = referenceRows.find(row => row.snapshot_date === source.snapshotDate);
  if (!anchor || !publicRow || anchor.market_cap_krw !== publicRow.market_cap_krw) return;

  // The union determines availability only. Each series keeps its own line breaks and values.
  const calendar = new Map(referenceRows.map(row => [row.snapshot_date, row]));
  const previousRecovery = getVerifiedTradeRecord(id, source, anchor.market_cap_krw);
  for (const point of previousRecovery?.monthEnds ?? []) {
    if (calendar.get(point.snapshotDate)?.market_cap_krw == null) {
      calendar.set(point.snapshotDate, { complex_id: id, snapshot_date: point.snapshotDate, market_cap_krw: point.value, rank_all: null });
    }
  }
  let previous = "";
  for (const row of observations) {
    const date = row.snapshot_date;
    const stamp = Date.parse(date + "T00:00:00Z");
    if (!Number.isFinite(stamp) || new Date(stamp).toISOString().slice(0, 10) !== date ||
        date <= previous || date > updates.sourceCutoff || !Number.isSafeInteger(row.market_cap_krw) || row.market_cap_krw <= 0) return;
    const existing = calendar.get(date)?.market_cap_krw;
    if (existing != null && existing !== row.market_cap_krw) return;
    calendar.set(date, row);
    previous = date;
  }
  if ([...scopeByDate.keys()].some(date => !(Number(calendar.get(date)?.market_cap_krw) > 0))) return;
  const partialDates = observations.filter(row => {
    const nextDay = new Date(Date.parse(row.snapshot_date + "T00:00:00Z") + 86_400_000);
    return nextDay.getUTCDate() !== 1;
  }).map(row => row.snapshot_date);
  if (partialDates.length !== record.partialDates.length ||
      partialDates.some((date, index) => date !== record.partialDates[index])) return;

  const latest = observations[observations.length - 1];
  // Add intervening month ends after the publication if a later supplement has a gap.
  const monthEnd = new Date(source.snapshotDate + "T00:00:00Z");
  for (monthEnd.setUTCMonth(monthEnd.getUTCMonth() + 2, 0);
       monthEnd.toISOString().slice(0, 10) <= latest.snapshot_date;
       monthEnd.setUTCMonth(monthEnd.getUTCMonth() + 2, 0)) {
    const date = monthEnd.toISOString().slice(0, 10);
    if (!calendar.has(date)) calendar.set(date, { complex_id: id, snapshot_date: date, market_cap_krw: null, rank_all: null });
  }
  const rows = [...calendar.values()];
  const dates = rows.filter(row => row.market_cap_krw != null && Number(row.market_cap_krw) > 0)
    .map(row => row.snapshot_date).sort();
  const scopedObservations = applyValuationScopes(observations, record.valuationScopes);
  return {
    observations: scopedObservations,
    availableFrom: dates[0],
    availableTo: dates[dates.length - 1],
    expectedPointCount: rows.length,
    excludedPointCount: rows.length - dates.length,
    missingMonthEnds: describeComplexHistory(rows, true).missingMonthEnds,
    referenceUpdate: {
      calculationDate: latest.snapshot_date,
      value: latest.market_cap_krw,
      partialDates,
      ...(scopeByDate.size ? { valuationScopes: record.valuationScopes } : {}),
      points: mapComplexChartHistoryRows(scopedObservations, { mode: period, maxPoints: observations.length }),
    },
  };
}
