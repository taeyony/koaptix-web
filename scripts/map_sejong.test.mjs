import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const require = createRequire(import.meta.url);
const compile = (module, filename) => module._compile(ts.transpileModule(readFileSync(filename, "utf8"), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
}).outputText, filename);
const previous = [require.extensions[".tsx"], require.extensions[".ts"]];
require.extensions[".tsx"] = require.extensions[".ts"] = compile;
const { MapProvinceList } = require("../src/components/home/MapProvinceList.tsx");
const { detailMapPath, mapDirectory, projectMapSample, summarizePublishedMap, unclassifiedMapNote } = require("../src/lib/koaptix/mapPresentation.ts");
const { getDistrictRankingHref } = require("../src/lib/koaptix/districtRankingHref.ts");
for (const [index, ext] of [".tsx", ".ts"].entries()) {
  if (previous[index]) require.extensions[ext] = previous[index];
  else delete require.extensions[ext];
}

const code = "KOREA_ALL";
const rows = [
  { name: "서울 송파구", query: "서울 송파구", count: 24, totalMarketCap: 126160893886454 },
  { name: "세종", query: "", count: 13, totalMarketCap: 10390102999981 },
  { name: "지역 확인 중", query: "", count: 5, totalMarketCap: 4765691499033 },
];
const example = { ok: true, aggregationBasis: "PUBLISHED_TOP1000", requestedUniverseCode: code,
  renderedUniverseCode: code, snapshot_date: "2026-12-08", sourceRowsUsed: 42, items: rows };
const render = directory => renderToStaticMarkup(React.createElement(MapProvinceList, { directory }));

test("coordinates and the map SDK are unnecessary for the province list, amount and ranking", () => {
  const directory = mapDirectory(rows, summarizePublishedMap(example, code), "fixture");
  assert.equal(directory.complexCount, 42);
  assert.equal(directory.totalMarketCapKrw, rows.reduce((sum, row) => sum + row.totalMarketCap, 0));
  assert.deepEqual(directory.entries.map(item => item.name), ["서울", "세종"]);
  assert.equal(directory.entries[1].totalMarketCap, 10390102999981);
  assert.equal(directory.entries[1].count, 13);
  const html = render(directory);
  assert.match(html, /42곳 중 37곳/);
  assert.match(html, /세종 13곳 · 10.39조 원/);
  assert.match(html, /href="\/ranking\?universe=SEJONG_ALL"/);
  assert.match(html, /지역 확인 중’ 5곳은 전체 표본에 포함되지만 시도별 합계에서는 제외/);
});

test("count, unified province and incomplete rows stay in the published scope", () => {
  const local = [{ name: "전남 목포시", query: "", count: 4, totalMarketCap: 5800000000000 },
    { name: "광주 북구", query: "", count: 1, totalMarketCap: 925000000000 }];
  const summary = summarizePublishedMap({ ...example, sourceRowsUsed: 5, items: local }, code);
  const directory = mapDirectory(local, summary, "fixture");
  assert.equal(directory.entries.length, 1);
  assert.equal(directory.entries[0].totalMarketCap, 6725000000000);
  assert.equal(directory.entries[0].count, 5);
  assert.doesNotMatch(render(directory), /지역 확인 중|세종/);
  assert.equal(unclassifiedMapNote(0), "");
  assert.equal(summarizePublishedMap({ ...example, sourceRowsUsed: 43 }, code), null);
  assert.equal(summarizePublishedMap(example, "SEJONG_ALL"), null);
  assert.equal(getDistrictRankingHref("세종", "SEOUL_ALL"), null);
  assert.equal(getDistrictRankingHref("지역 확인 중", code), null);
  assert.equal(getDistrictRankingHref("세종특별자치시", code), "/ranking?universe=SEJONG_ALL");
  assert.equal(getDistrictRankingHref("세종 세종특별자치시", code), "/ranking?universe=SEJONG_ALL");
  assert.notEqual(getDistrictRankingHref("광주시", "GYEONGGI_ALL"), "/ranking?universe=GWANGJU_ALL");
});

test("only verified members of the same Sejong sample open as individual complexes", () => {
  const mock = Array.from({ length: 13 }, (_, i) => ({
    complex_id: i + 1, apt_name_ko: "모의 단지 " + (i + 1), other_field: "unrelated",
    market_cap_krw: String(i === 12 ? 790102999981 : 800000000000),
  }));
  const sample = projectMapSample(mock);
  assert.deepEqual(Object.keys(sample[0]).sort(), ["id", "marketCapKrw", "name"]);
  const renderSample = members => {
    const items = [rows[0], { ...rows[1], name: "세종 세종특별자치시", sampleComplexes: members }, rows[2]];
    const summary = summarizePublishedMap({ ...example, items }, code);
    return render(mapDirectory(items, summary, "fixture"));
  };
  const html = renderSample(sample);
  assert.equal(html.match(/href="\/complex\//g)?.length, 13);
  assert.match(html, /세종 13곳 · 10.39조 원 · 단지 목록/);
  assert.match(html, /모의 단지 13/);
  assert.doesNotMatch(html, /unrelated/);
  for (const invalid of [sample.slice(1), [sample[1], ...sample.slice(1)],
    [{ ...sample[0], marketCapKrw: sample[0].marketCapKrw - 1 }, ...sample.slice(1)]]) {
    const fallback = renderSample(invalid);
    assert.doesNotMatch(fallback, /href="\/complex\//);
    assert.match(fallback, /세종 13곳 · 10.39조 원 · 세종 전체 랭킹/);
  }
  assert.match(detailMapPath(code), /include_sejong=1/);
  assert.match(detailMapPath(code, true), /include_changes=1/);
  assert.doesNotMatch(detailMapPath("SEOUL_ALL"), /include_sejong/);
});
