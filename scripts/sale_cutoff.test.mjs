import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { gunzipSync } from "node:zlib";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const require = createRequire(import.meta.url);
function load(file) {
  const source = readFileSync(new URL("../src/" + file, import.meta.url), "utf8");
  const code = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const exports = {};
  runInNewContext(code, { exports, URLSearchParams, require: name =>
    name.endsWith("/salePresentation") ? sales : require(name) }, { filename: file });
  return exports;
}
const sales = load("lib/koaptix/salePresentation.ts");
const { LatestVerifiedSale } = load("components/home/LatestVerifiedSale.tsx");
const { ComplexFactsLink } = load("components/home/ComplexFactsLink.tsx");
const { AreaPriceFilters } = load("components/AreaPriceFilters.tsx");
const render = (component, props) => renderToStaticMarkup(createElement(component, props));
const id = "5084";

test("헬리오시티 기존 신고 확보일과 최근 계약일은 별개다", () => {
  const archive = require("../src/lib/koaptix/data/verified-autumn-sales.json");
  const rows = JSON.parse(gunzipSync(Buffer.from(archive[Number(id) % archive.length], "base64")))[id].sales;
  const html = render(LatestVerifiedSale, {complexId: id, sale: sales.summarizeLatestSales(rows)});
  assert.match(html, /24억 7,000만 원<\/strong><span[^>]*>2026\/11\/14까지 확보한 신고 중 최근 계약/);
  assert.match(html, /2026-11-06<\/time> 계약 · 전용 49.32㎡ · 14층/);
});

test("주간 자료는 해당 확보일과 같은 날의 가격 범위를 표시한다", () => {
  const sale = sales.summarizeLatestSales([["2026-12-01", 200000, "78", 9], ["2026-12-01", 300000, "84", 12]]);
  const html = render(LatestVerifiedSale, {complexId: id, sale, asOf: "2026-12-15", confirmedOnly: true});
  assert.match(html, /20억 원 ~ 30억 원<\/strong><span[^>]*>2026\/12\/15까지 확보한 신고 중 최근 계약/);
  assert.match(html, /같은 날 2건/);
  assert.match(html, /확인된 거래만 표시/);
  assert.doesNotMatch(html, /11\/14/);
});

test("로딩과 오류는 확보일을 추정하지 않으며, 빈 자료에는 최근 계약을 붙이지 않는다", () => {
  for (const status of ["loading", "error"]) {
    assert.doesNotMatch(render(LatestVerifiedSale, {complexId:id, sale:null, status}), /2026|최근 계약/);
  }
  const empty = render(LatestVerifiedSale, {complexId:id, sale:null, asOf:"2026-12-15"});
  assert.match(empty, /2026-12-15까지 확보한 신고 중 이 단지로 확인된 매매가 없어요/);
  assert.doesNotMatch(empty, /최근 계약/);
});

test("검색은 전국 순위일이 아닌 신고 확보일과 계약일을 구분한다", () => {
  const sale = {date:"2026-11-06", low:247000, high:247000};
  const search = saleSummary => render(ComplexFactsLink, {id, name:"헬리오시티", location:"송파구",
    summary:{nationalRankNote:"2026-12-08 전국 1위", saleSummary}});
  assert.match(search(sale), /2026-12-08 전국 1위.*2026\/11\/14까지 확보한 신고 중 최근 계약.*2026-11-06 계약 · 24억 7,000만 원/);
  assert.match(search({...sale, asOf:"2026-12-15"}), /2026\/12\/15까지 확보한 신고/);
  assert.doesNotMatch(search(undefined), /최근 계약/);
});

test("면적별 비교는 해당 비교 자료의 확보일과 중앙값을 유지한다", () => {
  const selected = {band:84, priceManwon:300000, date:"2026-11-18", daySales:3, minArea:84.2, maxArea:84.6};
  const data = {asOf:"2026-12-01", selected, regionLabel:"서울", types:[selected], regional:[], noMatch:{}};
  const html = render(AreaPriceFilters, {data, name:"예시", path:"/", initialScope:"regional", keptQuery:""});
  assert.match(html, /30억 원.*중앙값.*2026\/12\/01까지 확보한 신고 중 최근 계약/);
});
