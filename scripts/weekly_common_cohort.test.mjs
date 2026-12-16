import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";

function load(file, deps = {}) {
  const module = { exports: {} };
  runInNewContext(ts.transpileModule(readFileSync(new URL("../src/lib/koaptix/" + file + ".ts", import.meta.url), "utf8"), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText, { module, exports: module.exports, require: name => { assert.ok(name in deps, name); return deps[name]; } });
  return module.exports;
}
const comparison = load("weeklyRankComparison");
const { buildCommonRankComparisons: build, commonRankDelta, commonRankTransition, needsMarketCapReview } = comparison;
const { sortRankingItems, selectMovementHighlights } = load("rankingPresentation", { "./weeklyRankComparison": comparison });
const { summarizeIndexRecords, summarizeIndexChanges } = load("indexRecordSummary");
const date = "2026-08-31";
const source = () => [20, 5, 30, null].map((rank, i) => ({ complex_id: String(i + 1), rank_all: i + 1, previous_rank_all: rank, source_previous_snapshot_date: "2026-08-24" }));
const table = { status: "ready", basis: "COMMON_COMPLEXES", snapshotDate: date,
  previousSnapshotDate: "2026-08-24", currentPublishedCount: 4, commonComplexCount: 3 };
const item = (id, value) => ({ complexId: id, rank: Number(id), rankDelta7d: 5000, snapshotDate: date, weeklyRankComparison: value });

test("population shrink cannot turn every common-cohort movement into a rise", () => {
  const rows = source(), before = JSON.stringify(rows), result = build(rows, 4, date);
  assert.equal(result.commonComplexCount, 3);
  assert.deepEqual(Array.from(result.comparisons.values(), x => x.delta), [1, -1, 0]);
  assert.equal(result.comparisons.has("4"), false);
  assert.equal(JSON.stringify(rows), before);
  assert.equal(commonRankTransition(item("2", result.comparisons.get("2"))), "지난주 1위 → 이번 주 2위 (같은 단지끼리 비교)");
});
test("newly included complexes do not change the shared cohort's ordering", () => {
  const rows = source(); rows.unshift({ complex_id: "99", rank_all: 1, previous_rank_all: null, source_previous_snapshot_date: table.previousSnapshotDate });
  rows.slice(1).forEach((row, i) => row.rank_all = i + 2);
  assert.deepEqual(Array.from(build(rows, 5, date).comparisons.values(), x => x.delta), [1, -1, 0]);
  const raw = { ...item("99", null), previousRankAll: null, rankMovement: "NEW" };
  assert.equal(comparison.commonRankMovement(raw), null);
  assert.equal(comparison.commonRankMovement(comparison.verifiedWeeklyRank(raw, { ...table, currentPublishedCount: 5 })), "NEW");
  assert.equal(comparison.commonRankMovement({ ...item("1", null), rankMovement: "UP" }), null);
});
test("a missing or wrong weekly table masks all legacy movements, including the reported 650/349/1 split", () => {
  const rows = Array.from({ length: 1000 }, (_, i) => {
    const movement = i < 650 ? "NEW" : i < 999 ? "DOWN" : "SAME";
    return { ...item(String(i + 1), null), name: "파크리오", previousRankAll: i < 650 ? null : i,
      rankMovement: movement, rank_movement: movement, rank_delta_w: -1, marketCapKrw: 1000, marketCapDeltaPct7d: 3 };
  });
  for (const meta of [undefined, { ...table, status: "unavailable", unavailableReason: "NO_WEEKLY_PREDECESSOR" },
      { ...table, previousSnapshotDate: "2026-08-23" }, { ...table, snapshotDate: "2026-09-01" },
      { ...table, basis: "ABSOLUTE" }, { ...table, commonComplexCount: 0 }]) {
    for (const row of rows) {
      const masked = comparison.verifiedWeeklyRank(row, meta);
      for (const key of ["rankMovement", "rank_movement", "rankDelta7d", "rank_delta_w", "previousRankAll", "previous_rank_all"]) {
        assert.equal(masked[key], null);
      }
      assert.equal(comparison.commonRankMovement(masked), null);
      assert.equal(masked.rank, row.rank);
      assert.equal(masked.marketCapKrw, row.marketCapKrw);
      assert.equal(masked.marketCapDeltaPct7d, row.marketCapDeltaPct7d);
    }
  }
});
test("an exact table keeps genuine changes and only confirms unambiguous entrants", () => {
  const values = build(source(), 4, date).comparisons;
  const entrant = { ...item("4", null), rankMovement: "NEW", previousRankAll: null };
  const bound = [item("1", values.get("1")), item("2", values.get("2")), item("3", values.get("3")), entrant]
    .map(row => comparison.verifiedWeeklyRank(row, table));
  assert.deepEqual(bound.map(comparison.commonRankMovement), ["UP", "DOWN", "SAME", "NEW"]);
  assert.equal(comparison.commonRankMovement(comparison.verifiedWeeklyRank(bound[3], undefined)), null);
  assert.equal(comparison.commonRankMovement(comparison.verifiedWeeklyRank(bound[1], { ...table, status: "unavailable" })), null);
  assert.equal(comparison.commonRankMovement(comparison.verifiedWeeklyRank(bound[1], { ...table, commonComplexCount: 2 })), null);
  for (const change of [{ previousRankAll: 1 }, { rank_movement: "DOWN" }, { weeklyRankComparison: {} }, { previousRankAll: undefined }]) {
    assert.equal(comparison.commonRankMovement(comparison.verifiedWeeklyRank({ ...entrant, ...change }, table)), null);
  }
  assert.throws(() => build(source().map(row => ({ ...row, previous_rank_all: null })), 4, date));
  assert.throws(() => build(source().map(row => row.previous_rank_all === null ? { ...row, source_previous_snapshot_date: null } : row), 4, date));
});
test("partial populations, duplicate IDs/ranks, and non-weekly provenance are rejected", () => {
  assert.throws(() => build(source(), 5, date), /Incomplete/);
  for (const mutate of [r => r[1].complex_id = "1", r => r[1].rank_all = 1,
    r => r[1].previous_rank_all = 20, r => r[1].source_previous_snapshot_date = "2026-08-23",
    r => r[1].previous_rank_all = 0, r => r[1].complex_id = null]) {
    const rows = source(); mutate(rows); assert.throws(() => build(rows, 4, date));
  }
  assert.throws(() => build(source(), 4, "2026-02-30"));
});
test("unknown comparison never falls back to a published absolute-rank difference", () => {
  assert.equal(commonRankDelta(item("1", null)), null);
  assert.equal(commonRankDelta(item("1", undefined)), null);
  assert.equal(commonRankDelta(item("1", { currentRank: 1, previousRank: 2, delta: 99, cohortSize: 2, previousSnapshotDate: "2026-08-24" })), null);
  const row = build(source(), 4, date).comparisons.get("1");
  assert.equal(commonRankDelta({ ...item("1", row), snapshotDate: "2026-09-01" }), null);
});
test("rank sorting uses shared-cohort values independently of a missing cap lookup", () => {
  const values = build(source(), 4, date).comparisons;
  const rows = [item("2", values.get("2")), item("4", null), item("1", values.get("1"))];
  assert.deepEqual(Array.from(sortRankingItems(rows, "rank-up"), x => x.complexId), ["1", "2", "4"]);
  assert.deepEqual(Array.from(sortRankingItems(rows, "rank-down"), x => x.complexId), ["2", "1", "4"]);
});
test("common-cohort ticker ignores absolute deltas and retains flagged capital changes", () => {
  const values = build(source(), 4, date).comparisons;
  const rows = [item("4", null), { ...item("1", values.get("1")), marketCapDeltaPct7d: 107.58 }, item("2", values.get("2"))];
  const chosen = selectMovementHighlights(rows, date, "common");
  assert.deepEqual(Array.from(chosen, x => x.complexId), ["1", "2"]);
  assert.equal(needsMarketCapReview(chosen[0]), true);
  assert.equal(rows[1].marketCapDeltaPct7d, 107.58);
  for (const pct of [-30, 30, -107.58]) assert.equal(needsMarketCapReview({ marketCapDeltaPct7d: pct }), true);
  for (const pct of [null, undefined, NaN, Infinity, 29.99]) assert.equal(needsMarketCapReview({ marketCapDeltaPct7d: pct }), false);
});
test("index summaries compress exact consecutive values without deleting original records", () => {
  const rows = [1, 2, 3].map(day => ({ snapshotDate: `2026-06-0${day}`, value: 12350.294, componentComplexCount: 13497 }));
  const before = JSON.stringify(rows), summary = summarizeIndexRecords(rows);
  assert.equal(summary.length, 1); assert.equal(summary[0].recordCount, 3);
  assert.equal(summary[0].endDate, "2026-06-03"); assert.equal(JSON.stringify(rows), before);
});
test("rounded-equal values, gaps, and constituent changes remain separate index records", () => {
  const rows = [
    { snapshotDate: "2026-06-01", value: 1000.01, componentComplexCount: 10 },
    { snapshotDate: "2026-06-02", value: 1000.02, componentComplexCount: 10 },
    { snapshotDate: "2026-06-04", value: 1000.02, componentComplexCount: 10 },
    { snapshotDate: "2026-06-05", value: 1000.02, componentComplexCount: 11 },
  ];
  assert.equal(summarizeIndexRecords(rows).length, 4);
  assert.equal(summarizeIndexRecords([]).length, 0);
});


test("change-log summaries compress identical observations while exposing gaps and preserving raw counts", () => {
  const rows = ["2026-04-12", "2026-04-14", "2026-04-15"].map(snapshotDate => ({ snapshotDate, value: 12317.1493, componentComplexCount: 13426 }));
  const before = JSON.stringify(rows), result = summarizeIndexChanges(rows);
  assert.equal(result.length, 1);
  assert.equal(result[0].recordCount, 3);
  assert.equal(result[0].unrecordedDays, 1);
  assert.equal(result[0].endDate, "2026-04-15");
  assert.equal(JSON.stringify(rows), before);
});

test("constituent changes, exact value differences and long gaps remain explicit in the change-log", () => {
  const result = summarizeIndexChanges([
    { snapshotDate: "2025-01-31", value: 1241.0702, componentComplexCount: 502 },
    { snapshotDate: "2026-04-12", value: 12317.1493, componentComplexCount: 13426 },
    { snapshotDate: "2026-04-14", value: 12317.1494, componentComplexCount: 13426 },
    { snapshotDate: "2026-04-15", value: 12317.1494, componentComplexCount: 13427 },
  ]);
  assert.equal(result.length, 4);
  assert.ok(result[1].previousGapDays > 400);
});
