import type { ComplexChartRange, DbComplexChartHistoryRow } from "./types";
import { deduplicateComplexHistoryObservations, hasComplexHistoryBoundary } from "./mappers";

export function describeComplexHistory(rows: readonly DbComplexChartHistoryRow[], reference: boolean) {
  const ordered = deduplicateComplexHistoryObservations(rows.map(row => {
    const value = Number(row.market_cap_krw);
    return {
      snapshotDate: row.snapshot_date,
      value: Number.isSafeInteger(value) && value > 0 ? value : null,
      sourceKey: row.sourceKey, segmentKey: row.segmentKey, breakBefore: row.breakBefore,
    };
  }));
  const recentObservations = ordered.flatMap(row => row.value === null ? [] : [{ snapshotDate: row.snapshotDate, value: row.value }]).slice(-2);
  const missingMonthEnds: NonNullable<ComplexChartRange["missingMonthEnds"]> = [];
  let previous = -1;
  if (reference) {
    ordered.forEach((row, index) => {
      if (row.value === null) return;
      if (previous !== -1 && index > previous + 1) {
        missingMonthEnds.push({ after: ordered[previous].snapshotDate, first: ordered[previous + 1].snapshotDate,
          last: ordered[index - 1].snapshotDate, before: row.snapshotDate });
      }
      previous = index;
    });
  }
  const [prior, latest] = ordered.slice(-2);
  // The reference package contains a start date and verified month ends. Exclude
  // the initial partial month, discontinuities and any intervening missing value.
  let continuousMonthEnds = false;
  if (reference && prior?.value != null && latest?.value != null && prior.sourceKey &&
      !hasComplexHistoryBoundary(prior, latest)) {
    const end = new Date(latest.snapshotDate + "T00:00:00Z");
    const year = end.getUTCFullYear(), month = end.getUTCMonth();
    continuousMonthEnds = latest.snapshotDate === new Date(Date.UTC(year, month + 1, 0)).toISOString().slice(0, 10) &&
      prior.snapshotDate === new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
  }
  return { recentObservations, continuousMonthEnds, missingMonthEnds };
}
