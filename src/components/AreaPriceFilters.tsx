"use client";

import { useState } from "react";
import type { getAreaPriceComparison } from "../lib/koaptix/areaPricePeers.server";
import { formatSaleAmount, latestSaleCaption } from "../lib/koaptix/salePresentation";

type Data = NonNullable<ReturnType<typeof getAreaPriceComparison>>;
type Basis = Data["selected"];
type Scope = "regional" | "other";
const scopes = [["regional", "해당 지역 내"], ["other", "전국 다른 지역"]] as const;
const chip = "inline-flex min-h-11 items-center rounded-lg border px-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2";
const active = "border-accent bg-[var(--ko-accent-soft)] text-accent";
const inactive = "border-[var(--ko-border)] text-muted hover:text-accent";
const numbers = new Intl.NumberFormat("ko-KR", { maximumFractionDigits: 10 });

function measured(basis: Basis) {
  const lo = numbers.format(Number(basis.minArea));
  const hi = numbers.format(Number(basis.maxArea));
  return lo === hi ? lo + "㎡" : lo + "–" + hi + "㎡";
}

function dataAttributes(basis: Basis) {
  return { "data-band":basis.band, "data-price-manwon":basis.priceManwon, "data-day-sales":basis.daySales,
    "data-area-min":basis.minArea, "data-area-max":basis.maxArea };
}

export function AreaPriceFilters({ data, name, path, keptQuery, initialScope }: {
  data: Data; name: string; path: string; keptQuery: string; initialScope: Scope;
}) {
  const [scope, setScope] = useState(initialScope);
  const { selected, regionLabel } = data;
  const rows = scope === "other" ? data.other : data.regional;
  const region = scope === "other" ? regionLabel + " 외 지역" : regionLabel;
  const missing = data.noMatch[scope];
  const earlier = missing?.earlierSale;
  const filters = new URLSearchParams(keptQuery);
  if (scope === "other") filters.set("peerScope", "other");
  function linkedRecord(href: string) {
    if (filters.get("salesEdition") !== "archive") return href;
    const target = new URL(href, "https://koaptix.invalid");
    target.searchParams.set("salesEdition", "archive");
    return target.pathname + target.search + target.hash;
  }
  function areaHref(band: number) {
    const params = new URLSearchParams(filters);
    params.set("peerArea", String(band));
    return path + "?" + params + "#area-price-peers";
  }
  function changeScope(next: Scope) {
    if (next === scope) return;
    const url = new URL(window.location.href);
    if (next === "other") url.searchParams.set("peerScope", "other");
    else url.searchParams.delete("peerScope");
    url.searchParams.set("peerArea", String(selected.band));
    url.hash = "area-price-peers";
    // Let Next sync useSearchParams while preserving the visit and update-restoration records.
    const visitState = { ...window.history.state };
    delete visitState.__NA;
    delete visitState._N;
    window.history.replaceState(visitState, "", url);
    setScope(next);
  }
  return <>
    <div className="mt-3">
      {data.types.length <= 6
        ? <nav aria-label="비교할 전용면적" className="flex flex-wrap gap-2">
          {data.types.map(({band}) => <a href={areaHref(band)} key={band} data-band={band}
            aria-current={selected.band === band ? "page" : undefined}
            className={chip + " " + (selected.band === band ? active : inactive)}>전용 {band}㎡형</a>)}
        </nav>
        : <form method="get" action={path + "#area-price-peers"} className="flex flex-wrap items-center gap-2">
          {Array.from(filters, ([key, value]) => <input type="hidden" key={key} name={key} value={value} />)}
          <label className="text-sm font-semibold" htmlFor="peer-area-select">비교할 전용면적</label>
          <select id="peer-area-select" name="peerArea" defaultValue={selected.band}
            onChange={e=>e.currentTarget.form?.requestSubmit()} className={chip + " bg-surface text-ink"}>
            {data.types.map(({band}) => <option key={band} value={band}>전용 {band}㎡형</option>)}
          </select>
          <noscript><button className={chip + " " + inactive} type="submit">조회</button></noscript>
        </form>}
    </div>
    <div data-testid="area-price-target" {...dataAttributes(selected)} className="mt-4 rounded-xl bg-[var(--ko-accent-soft)] p-4">
      <p className="text-sm font-semibold">{name} · 전용 {selected.band}㎡형</p>
      <p className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <strong className="text-xl font-bold tabular-nums">{formatSaleAmount(selected.priceManwon)}</strong>
        {selected.daySales > 1 && <span className="text-sm">중앙값</span>}
        <span className="break-keep text-caption text-muted">{latestSaleCaption(data.asOf)}</span>
      </p>
      <p className="mt-1 text-sm text-muted"><time dateTime={selected.date}>{selected.date}</time> 계약 · {measured(selected)} · 당일 {selected.daySales}건</p>
    </div>
    <div role="group" aria-label="실거래가 비교 지역" className="mt-4 flex flex-wrap gap-2">
      {scopes.map(([key,label]) => <button type="button" key={key} aria-pressed={scope === key}
        onClick={()=>changeScope(key)} aria-controls="area-price-peer-results" className={chip + " " + (scope === key ? active : inactive)}>{label}</button>)}
    </div>
    <div id="area-price-peer-results" aria-live="polite" className="mt-3">
      {rows.length ? <>
        <p className="text-sm text-muted">{latestSaleCaption(data.asOf)}을 비교해, {region}에서 가격 차이 10% 이내인 단지를 가까운 금액순으로 보여드려요.</p>
        <ul aria-label={region + " 비슷한 가격 단지"} className="mt-2 divide-y divide-[var(--ko-border)]">
          {rows.map(row=><li key={row.id}><a href={linkedRecord(row.href)} data-peer-id={row.id} {...dataAttributes(row)}
            className="flex min-h-14 flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-3 focus-visible:outline-2 hover:text-accent">
            <span className="min-w-0"><strong className="break-words">{row.name}</strong>{" "}
              <span className="text-sm text-muted">{row.location}</span>
              <span className="mt-1 block text-caption text-muted"><time dateTime={row.date}>{row.date}</time> 계약 · {measured(row)} · 당일 {row.daySales}건</span>
            </span>
            <span className="font-semibold tabular-nums">{formatSaleAmount(row.priceManwon)}{row.daySales > 1 && <small className="ml-1 font-normal">중앙값</small>}</span>
          </a></li>)}
        </ul>
      </> : missing && <div data-testid="area-price-empty" className="space-y-2 text-sm">
        <p className="font-semibold">{region}의 공개 자료에서 최근 거래가 차이가 10% 이내인 다른 단지는 없어요.</p>
        {missing.comparableSites ? <p className="text-muted">공개 자료에서 전용 {selected.band}㎡형이 거래된 다른 단지 {numbers.format(missing.comparableSites)}곳을 확인했어요.
          {" "}각 단지의 마지막 계약일 가격은 모두 비교 범위({formatSaleAmount(selected.priceManwon * 9 / 10)} ~ {formatSaleAmount(selected.priceManwon * 11 / 10)}) 밖이에요.</p>
          : <p className="text-muted">{data.asOf} 기준, 최근 12개월 동안 이 지역의 다른 단지에서 확인된 전용 {selected.band}㎡형 거래가 없어요.</p>}
        {earlier && <div className="mt-3 rounded-xl border border-[var(--ko-border)] p-3" data-testid="area-price-earlier-sale">
          <h3 className="font-semibold">비슷한 가격에 실제로 거래된 사례</h3>
          <p className="mt-2"><strong>{earlier.name}</strong> · {earlier.location}</p>
          <p><time dateTime={earlier.date}>{earlier.date}</time> · 전용 {earlier.area}㎡ · <strong>{formatSaleAmount(earlier.priceManwon)}</strong></p>
          <p className="mt-1 text-muted">이 단지의 마지막 계약일(<time dateTime={earlier.latest.date}>{earlier.latest.date}</time>)
            {earlier.latest.daySales > 1 ? " 중앙값은 " : " 가격은 "}{formatSaleAmount(earlier.latest.priceManwon)}이에요.</p>
          <a href={linkedRecord(earlier.href)} className="ko-text-link mt-1 inline-flex min-h-11 items-center" data-peer-sale-id={earlier.id}>해당 계약 내역 보기</a>
        </div>}
      </div>}
    </div>
    <details className="mt-3 border-t border-[var(--ko-border)] text-sm text-muted">
      <summary className="min-h-11 cursor-pointer py-3 font-semibold">면적과 가격 비교 기준</summary>
      <p>전용 {selected.band}㎡형은 {selected.band}㎡ 이상 {selected.band + 1}㎡ 미만이에요. {data.asOf} 기준 최근 12개월에 거래가 많았던 면적부터 보여드려요. 비교 가격은 각 단지에서 가장 최근에 계약한 유효 매매를 기준으로 해요. 같은 날 여러 건이면 가운데 가격을 쓰고, 짝수면 가운데 두 가격의 평균을 써요.</p>
    </details>
  </>;
}
