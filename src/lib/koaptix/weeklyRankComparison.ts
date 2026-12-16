import type { RankMovement, RankingItem, WeeklyRankComparison, WeeklyRankComparisonMetadata } from "./types";

export type CommonRankSourceRow = {
  complex_id: string | number | null;
  rank_all: string | number | null;
  previous_rank_all?: string | number | null;
  source_previous_snapshot_date?: string | null;
};

export function previousWeekDate(snapshotDate: string): string {
  const date = new Date(snapshotDate + "T00:00:00Z");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(snapshotDate) || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== snapshotDate) {
    throw new Error("Invalid comparison date");
  }
  date.setUTCDate(date.getUTCDate() - 7);
  return date.toISOString().slice(0, 10);
}

/** A separate ordinal comparison. Never changes a published rank or value. */
export function buildCommonRankComparisons(rows: readonly CommonRankSourceRow[], expectedCount: number, snapshotDate: string) {
  if (!Number.isSafeInteger(expectedCount) || expectedCount < 1 || rows.length !== expectedCount) {
    throw new Error("Incomplete current rank population");
  }
  const previousSnapshotDate = previousWeekDate(snapshotDate);
  const ids = new Set<string>();
  const previousRanks = new Set<number>();
  const ordered = [...rows].sort((a, b) => Number(a.rank_all) - Number(b.rank_all));
  const common: { id: string; previousRank: number }[] = [];
  ordered.forEach((row, index) => {
    const id = String(row.complex_id ?? "");
    const rank = Number(row.rank_all);
    if (!/^[1-9]\d*$/.test(id) || ids.has(id) || rank !== index + 1) throw new Error("Invalid or duplicate current rank");
    ids.add(id);
    if (row.source_previous_snapshot_date !== previousSnapshotDate || row.previous_rank_all === undefined) {
      throw new Error("Invalid exact weekly predecessor");
    }
    if (row.previous_rank_all === null) return;
    const previousRank = Number(row.previous_rank_all);
    if (!Number.isSafeInteger(previousRank) || previousRank < 1 || previousRanks.has(previousRank)) {
      throw new Error("Invalid exact weekly predecessor");
    }
    previousRanks.add(previousRank);
    common.push({ id, previousRank });
  });
  if (!common.length) throw new Error("No verified common rank population");
  const previousPositions = new Map([...common].sort((a, b) => a.previousRank - b.previousRank).map((row, i) => [row.id, i + 1]));
  const comparisons = new Map<string, WeeklyRankComparison>();
  common.forEach((row, i) => {
    const currentRank = i + 1;
    const previousRank = previousPositions.get(row.id)!;
    comparisons.set(row.id, { currentRank, previousRank, delta: previousRank - currentRank, cohortSize: common.length, previousSnapshotDate });
  });
  return { comparisons, commonComplexCount: common.length, currentPublishedCount: rows.length, previousSnapshotDate };
}

/** Missing/invalid common-cohort data must never fall back to absolute-rank deltas. */
export function commonRankDelta(item: Pick<RankingItem, "snapshotDate" | "weeklyRankComparison">): number | null {
  const comparison = item.weeklyRankComparison;
  if (!comparison || !item.snapshotDate) return null;
  try {
    if (comparison.previousSnapshotDate !== previousWeekDate(item.snapshotDate)) return null;
  } catch { return null; }
  const { currentRank, previousRank, cohortSize, delta } = comparison;
  return [currentRank, previousRank, cohortSize].every(value => Number.isSafeInteger(value) && value > 0) &&
    currentRank <= cohortSize && previousRank <= cohortSize && Number.isSafeInteger(delta) && delta === previousRank - currentRank ? delta : null;
}

export function commonRankTransition(item: Pick<RankingItem, "snapshotDate" | "weeklyRankComparison">): string | null {
  if (commonRankDelta(item) === null) return null;
  const value = item.weeklyRankComparison!;
  return value.previousRank === value.currentRank ? `지난주와 같은 ${value.currentRank}위`
    : `지난주 ${value.previousRank}위 → 이번 주 ${value.currentRank}위 (같은 단지끼리 비교)`;
}

export function isWeeklyRankTableReady(
  table: WeeklyRankComparisonMetadata | undefined, date?: string | null,
): table is WeeklyRankComparisonMetadata & { currentPublishedCount: number; commonComplexCount: number } {
  if (!date || table?.status !== "ready" || table.basis !== "COMMON_COMPLEXES" ||
      table.unavailableReason || table.snapshotDate !== date ||
      !Number.isSafeInteger(table.currentPublishedCount) || !Number.isSafeInteger(table.commonComplexCount) ||
      !table.commonComplexCount || table.commonComplexCount < 1 ||
      !table.currentPublishedCount || table.currentPublishedCount < table.commonComplexCount) return false;
  try { return table.previousSnapshotDate === previousWeekDate(date); } catch { return false; }
}

/** A raw NEW can refer to a different publication. Bind it to this exact week,
 * independently of price history. Also applied when reading older API payloads. */
export function verifiedWeeklyRank<T extends RankingItem>(item: T, table?: WeeklyRankComparisonMetadata): T {
  if (isWeeklyRankTableReady(table, item.snapshotDate)) {
    if (item.weeklyRankComparison?.cohortSize === table.commonComplexCount && commonRankDelta(item) !== null) {
      return item;
    }
    if (item.weeklyRankComparison === null && item.previousRankAll === null && item.previous_rank_all == null &&
        table.currentPublishedCount > table.commonComplexCount &&
        item.rankMovement === "NEW" && (item.rank_movement === undefined || item.rank_movement === "NEW")) {
      return { ...item, weeklyEntryDate: table.previousSnapshotDate, rankDelta7d: null, rank_delta_w: null };
    }
  }
  return { ...item, weeklyRankComparison: null, weeklyEntryDate: undefined, rankMovement: null, rank_movement: null,
    previousRankAll: null, previous_rank_all: null, rankDelta7d: null, rank_delta_w: null };
}

export function commonRankMovement(item: Pick<RankingItem, "snapshotDate" | "weeklyRankComparison" | "weeklyEntryDate" | "rankMovement">): RankMovement | null {
  const delta = commonRankDelta(item);
  if (delta !== null) return delta > 0 ? "UP" : delta < 0 ? "DOWN" : "SAME";
  if (!item.snapshotDate || !item.weeklyEntryDate || item.weeklyRankComparison !== null || item.rankMovement !== "NEW") return null;
  try { return item.weeklyEntryDate === previousWeekDate(item.snapshotDate) ? "NEW" : null; } catch { return null; }
}

/** A review flag, not evidence of an erroneous price and not an exclusion rule. */
export function needsMarketCapReview(item: Pick<RankingItem, "marketCapDeltaPct7d">): boolean {
  return typeof item.marketCapDeltaPct7d === "number" && Number.isFinite(item.marketCapDeltaPct7d) && Math.abs(item.marketCapDeltaPct7d) >= 30;
}
