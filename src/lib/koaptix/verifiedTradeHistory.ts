import data from "./data/complex-history-trade-review-20261119.json";
import type { ComplexChartPeriod, ComplexValuationScope } from "./types";
import { applyValuationScopes, mapComplexChartHistoryRows } from "./mappers";
import type { ComplexHistoryReferenceSource } from "./complexHistoryReference";
import { previousWeekDate } from "./weeklyRankComparison";

type TradeRecord = {
  households: number;
  monthEnds: { snapshotDate: string; value: number; breakBefore?: boolean }[];
  previousWeekValue: number | null;
};
const records: Readonly<Record<string, TradeRecord | undefined>> = data.complexes;

// Called only after the reference endpoint matches the live public anchor for this ID.
export function getVerifiedTradeRecord(id: string, source: ComplexHistoryReferenceSource, anchorValue: number | null) {
  const record = Object.hasOwn(records, id) ? records[id] : undefined;
  const last = record?.monthEnds.at(-1);
  if (!record || !last || source.generationId !== data.publicationGeneration || source.publicationVersion !== data.publicationVersion ||
      source.snapshotDate !== data.snapshotDate || last.snapshotDate !== data.snapshotDate || last.value !== anchorValue ||
      data.previousWeekDate !== previousWeekDate(last.snapshotDate)) return undefined;
  return record;
}

export function verifiedTradeHistory(id: string, source: ComplexHistoryReferenceSource, anchorValue: number | null, period: ComplexChartPeriod, scopes?: ComplexValuationScope[]) {
  const record = getVerifiedTradeRecord(id, source, anchorValue);
  if (!record) return undefined;
  const last = record.monthEnds[record.monthEnds.length - 1];
  const rows = record.monthEnds.map(row => ({
    complex_id: id, snapshot_date: row.snapshotDate, market_cap_krw: row.value, rank_all: null,
    breakBefore: row.breakBefore,
  }));
  const observations = applyValuationScopes(rows, scopes?.filter(scope => scope.households === record.households));
  const points = mapComplexChartHistoryRows(observations, { mode: period, maxPoints: rows.length });
  const previous = record.previousWeekValue;
  return {
    observations,
    availableFrom: record.monthEnds[0].snapshotDate,
    verifiedOn: data.verifiedOn,
    households: record.households,
    points,
    week: previous != null && Number.isSafeInteger(previous) && previous > 0
      ? { previousDate: data.previousWeekDate, previousValue: previous, date: last.snapshotDate, value: last.value }
      : undefined,
  };
}
