import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const modules = new Map();
function load(file) {
  if (modules.has(file)) return modules.get(file).exports;
  const module = { exports: {} };
  modules.set(file, module);
  const code = ts.transpileModule(readFileSync(file, "utf8"), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText;
  runInNewContext(code, { module, exports: module.exports, URLSearchParams, process: { env: { NODE_ENV: "production" } }, require(name) {
    if (name === "next/link") return { __esModule: true, default: ({ prefetch, ...props }) => React.createElement("a", props) };
    if (!name.startsWith(".")) return require(name);
    const resolved = path.resolve(path.dirname(file), name);
    if (resolved.endsWith(".module.css")) return {};
    if (resolved.endsWith(".json") || resolved.endsWith(".cjs")) return require(resolved);
    return load([resolved + ".ts", resolved + ".tsx", path.join(resolved, "index.ts")].find(existsSync));
  } }, { filename: file });
  return module.exports;
}
const { HomeV2Insights } = load(path.join(root, "src/components/home/v2/HomeV2Insights.tsx"));
const { commonRankDelta } = load(path.join(root, "src/lib/koaptix/weeklyRankComparison.ts"));
const item = (id, currentRank, previousRank, changes = {}) => ({
  complexId: String(id), name: `테스트 단지 ${id}`, rank: id, snapshotDate: "2026-08-31", universeCode: "KOREA_ALL",
  rankDelta7d: 5000, marketCapDeltaPct7d: null, cityName: "서울", sigunguName: "송파구", legalDongName: "가락동",
  weeklyRankComparison: currentRank === null ? null : { currentRank, previousRank, delta: previousRank - currentRank, cohortSize: 3, previousSnapshotDate: "2026-08-24" },
  ...changes,
});
function render(items, changes = {}) {
  return renderToStaticMarkup(React.createElement(HomeV2Insights, {
    items, rising: items.filter(row => commonRankDelta(row) > 0), falling: items.filter(row => commonRankDelta(row) < 0),
    comparison: { status: "ready", basis: "COMMON_COMPLEXES", snapshotDate: "2026-08-31", previousSnapshotDate: "2026-08-24", currentPublishedCount: Math.max(4, items.length), commonComplexCount: 3 },
    status: "ready", snapshotDate: "2026-08-31", universeCode: "KOREA_ALL", universeLabel: "대한민국 전체", ...changes,
  }));
}
const text = html => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

test("the home map article keeps its original summary and links to the current map separately", () => {
  const { ArticleCard } = load(path.join(root, "src/components/insights/EditionCards.tsx"));
  const { getInsight, issueDate } = load(path.join(root, "src/lib/koaptix/insights/index.ts"));
  const article = getInsight("capital-across-the-published-map");
  const html = renderToStaticMarkup(React.createElement(ArticleCard, { article, source: "recent" }));
  assert.ok(html.includes(`<p>${article.summary}</p>`));
  assert.ok(text(html).includes(issueDate(article.publishedAt) + " 발행"));
  const links = html.match(/<a [^>]*>.*?<\/a>/gs);
  assert.equal(links.length, 2);
  assert.ok(links[0].includes(`href="/insights/${article.slug}"`));
  assert.ok(links[1].includes('href="/map?universe=KOREA_ALL"'));
  assert.match(links[1], /최신 지도 보기/);
});

test("one insights region contains the counts and movers with an explicit complete denominator", () => {
  const html = render([item(1, 1, 2), item(2, 2, 1), item(3, 3, 3), item(4, null, null, { rankMovement: "NEW", weeklyEntryDate: "2026-08-24" })]);
  assert.equal((html.match(/id="insights"/g) || []).length, 1);
  assert.match(text(html), /표시한 단지 4개 = 비교 가능 3개 \+ 비교 자료 없음 1개/);
  assert.match(text(html), /지난 기록에 순위 없음 1개 · 기타 비교 미확인 0개/);
  assert.match(html, /movement=up&amp;sort=rank-up/);
  assert.match(html, /movement=down&amp;sort=rank-down/);
  assert.match(html, /지난주 2위 → 이번 주 1위 \(같은 단지끼리 비교\)/);
  assert.doesNotMatch(html, /5,000|sort=cap-up/);
});

test("a subset with no falls has a disabled button rather than an empty-result link", () => {
  const html = render([item(1, 1, 2)]);
  assert.match(html, /movement=up&amp;sort=rank-up/);
  assert.doesNotMatch(html, /href="[^"]*movement=down/);
  assert.match(html, /<button[^>]*disabled=""[^>]*>순위 하락 단지 · 0개<\/button>/);
  assert.match(text(html), /순위가 내린 단지는 없어요/);
});

test("unchanged, new-only and empty boards do not open rise/fall filters", () => {
  for (const items of [[item(1, 1, 1)], [item(4, null, null, { rankMovement: "NEW", weeklyEntryDate: "2026-08-24" })], []]) {
    const html = render(items);
    assert.doesNotMatch(html, /href="[^"]*movement=/);
    assert.equal((html.match(/<button[^>]*disabled=""/g) || []).length, 2);
  }
  assert.match(text(render([item(4, null, null, { rankMovement: "NEW", weeklyEntryDate: "2026-08-24" })])), /‘그대로’로 집계하지 않아요/);
});

test("loading, unavailable and error responses cannot display stale movement cards", () => {
  for (const status of ["loading", "unavailable", "error"]) {
    const html = render([item(1, 1, 2)], { status });
    assert.doesNotMatch(html, /href="[^"]*movement=|테스트 단지 1/);
    assert.match(html, /role="status"/);
  }
  assert.doesNotMatch(render([item(1, 1, 2)], { comparison: { status: "unavailable" } }), /href="[^"]*movement=|테스트 단지 1/);
});

test("missing and non-weekly tables cannot suggest rank changes or a drop", () => {
  for (const comparison of [undefined, { status: "unavailable" }, {
    status: "ready", basis: "COMMON_COMPLEXES", snapshotDate: "2026-08-31",
    previousSnapshotDate: "2026-08-23", currentPublishedCount: 4, commonComplexCount: 3,
  }]) {
    assert.doesNotMatch(render([item(1, 2, 1)], { comparison }), /순위 하락 단지|테스트 단지 1|▼/);
  }
});

test("both card layouts ignore unverified NEW and DOWN while retaining verified changes", () => {
  const { RankingCard } = load(path.join(root, "src/components/home/RankingCard.tsx"));
  const { previousWeekDate, verifiedWeeklyRank } = load(path.join(root, "src/lib/koaptix/weeklyRankComparison.ts"));
  const snapshotDate = new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
  const table = { status: "ready", basis: "COMMON_COMPLEXES", snapshotDate,
    previousSnapshotDate: previousWeekDate(snapshotDate), currentPublishedCount: 4, commonComplexCount: 3 };
  const entry = { ...item(4, null, null), snapshotDate, rankMovement: "NEW", previousRankAll: null, rankDelta7d: null };
  const decline = { ...item(2, 2, 1), snapshotDate, rankMovement: "DOWN", rankDelta7d: -45 };
  decline.weeklyRankComparison.previousSnapshotDate = table.previousSnapshotDate;
  for (const variant of ["full-board", "default"]) {
    const renderCard = row => renderToStaticMarkup(React.createElement(RankingCard, { item: row, variant, currentSnapshotDate: snapshotDate }));
    for (const row of [entry, { ...decline, weeklyRankComparison: null }, verifiedWeeklyRank(decline, undefined)]) {
      assert.doesNotMatch(renderCard(row), /전주 대상에 없던 단지|새로 진입|▼|계단 하락|순위 하락/);
    }
    assert.match(renderCard(verifiedWeeklyRank(entry, table)), /전주 대상에 없던 단지|새로 진입/);
    assert.match(renderCard(verifiedWeeklyRank(decline, table)), /▼ 1/);
  }
});

test("only API-provided exact-week capital comparisons contribute to capital counts", () => {
  const rows = [item(1, 1, 2, { historySnapshotDate: "2026-08-24", marketCapDeltaPct7d: 10 }),
    item(2, 2, 1, { historySnapshotDate: "2026-08-24", marketCapDeltaPct7d: -5 }),
    item(3, 3, 3, { historySnapshotDate: "2026-08-24", marketCapDeltaPct7d: 0 }),
    item(4, null, null, { historySnapshotDate: "2026-08-23", marketCapDeltaPct7d: 100 })];
  const value = text(render(rows));
  assert.match(value, /검증된 3개 중 시총 상승 ▲ 1개 · 그대로 1개 · 하락 ▼ 1개/);
  assert.match(value, /나머지 1개는 비교 자료 확인 중/);
  assert.doesNotMatch(value, /100\.00%/);
});

test("missing capital evidence stays unknown while the actual comparison dates remain visible", () => {
  const value = text(render([item(1, 1, 2)]));
  assert.match(value, /2026-08-24 → 2026-08-31/);
  assert.match(value, /시총 증감은 비교 자료 확인 중/);
  assert.doesNotMatch(value, /시총 상승 ▲ 0개|이번 주 시총 상승/);
});
