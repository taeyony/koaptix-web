"use client";

import { useState } from "react";

type Item = {key:string; label:string; origin:string; region:string; count:number};
const clean = (s:string) => s.replace(/\s+/g,"").toLowerCase();

export function AreaList({items}:{items:Item[]}) {
  const [query,setQuery] = useState("");
  const term=clean(query);
  const list=items.filter(x => term ? [x.label,x.origin,x.region].some(s => clean(s).includes(term)) : x.count>=5);
  return <>
    <div className="mt-6 flex items-center rounded-xl border border-[var(--ko-border)] bg-surface px-4 focus-within:border-accent">
      <svg width="20" height="20" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-muted">
        <circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>
      </svg>
      <input type="search" aria-label="지구 검색" value={query} onChange={e=>setQuery(e.target.value)}
        className="h-13 min-w-0 flex-1 bg-transparent pl-3 text-base outline-none" placeholder="지구명, 원사업명, 시·군·구 검색" />
      {query && <button type="button" className="min-h-11 text-sm text-accent" onClick={()=>setQuery("")}>지우기</button>}
    </div>
    <p className="mt-2 break-keep text-sm leading-6 text-muted">금액을 확인한 단지가 5곳 이상인 지구부터 보여 드려요. 1~4곳인 지구도 검색할 수 있어요.</p>
    <div className="mb-3 mt-6 flex flex-wrap items-center justify-between gap-2">
      <h2 aria-live="polite" className="font-bold">{term ? "검색 결과 " : "주요 지구 "}{list.length}개</h2>
      <span className="text-xs text-muted">부산 해운대1,2 · 경계 자료 준비 중</span>
    </div>
    {list.length===0 && <p className="py-5 text-sm text-muted">표시할 지구가 없어요.</p>}
    <ul className="grid gap-3 sm:grid-cols-2">
      {list.map(x=><li key={x.key}>
        <a className="block h-full rounded-2xl border border-[var(--ko-border)] bg-surface p-4 hover:border-accent" data-testid="area-choice" href={"/regions/jigu?id="+x.key}>
          <p className="text-xs text-muted">{x.region}</p>
          <div className="my-1 flex items-center justify-between gap-2">
            <h3 className="break-keep text-lg font-semibold">{x.label}</h3>
            <span className="shrink-0 rounded-lg bg-[var(--ko-accent-soft)] px-2 py-1 text-sm font-semibold text-accent">{x.count}곳</span>
          </div>
          <p className="break-keep text-sm text-muted">원사업명 · {x.origin}</p>
        </a>
      </li>)}
    </ul>
  </>;
}
