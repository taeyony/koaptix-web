"use client";

import { useSearchParams } from "next/navigation";
import { Component, useCallback, useMemo, useState, type ReactNode } from "react";
import type AreaMap from "./AreaMap";

class MapBoundary extends Component<{children:ReactNode; failed:()=>void}, {failed:boolean}> {
  state={failed:false};
  static getDerivedStateFromError() { return {failed:true}; }
  componentDidCatch() { this.props.failed(); }
  render() { return this.state.failed ? null : this.props.children; }
}
import { Choice, locationParts, provinces } from "../RegionControls";
import { type Area, areaHref, Summary } from "./AreaSummary";

const clean = (s:string) => s.replace(/\s+/g,"").toLowerCase();

export function AreaList({ items }: { items:Area[] }) {
  const params = useSearchParams();
  const [MapPanel,setMapPanel]=useState<typeof AreaMap>();
  const [view,setView]=useState<"list"|"map"|"error">("list");
  const failed=useCallback(()=>setView("error"),[]);
  function openMap(){
    if(!process.env.NEXT_PUBLIC_KAKAO_MAP_API_KEY){ failed(); return; }
    setView("map");
    if (!MapPanel) void import("./AreaMap").then(m=>setMapPanel(()=>m.default),failed);
  }
  const all = useMemo(()=>items.map(item=>({
    ...item, places:item.region.split(" · ").map(locationParts)
  })),[items]);
  const names = provinces(all.flatMap(x=>x.places.map(p=>p.province)));
  const selected = params.get("sido") || "";
  const sido = names.includes(selected) ? selected : "";
  const local = sido ? all.filter(x=>x.places.some(p=>p.province===sido)) : all;
  const places = local.flatMap(x=>x.places.filter(p=>p.province===sido));
  const cities = [...new Set(places.map(p=>p.city))].sort((a,b)=>a.localeCompare(b,"ko"));
  const city = cities.find(s=>s===params.get("sgg")) ?? "";
  const query = params.get("q") || "";
  const within = city ? local.filter(x=>x.places.some(p=>p.province===sido && p.city===city)) : local;
  const term = clean(query);
  const hits = (x:Area) => [x.label,x.origin,x.region].some(s=>clean(s).includes(term));
  const filtered = term ? within.filter(hits) : within;
  const nationwide = Boolean(sido && term && !filtered.length);
  const results = nationwide ? all.filter(hits) : filtered;
  const list = !sido && !term ? results.filter(x=>x.count>=5) : results;
  const byCity = sido && !nationwide ? cities.filter(c=>!city || city===c) : [""];
  const groups = byCity.map(c=>({
    name: c ? places.find(p=>p.city===c)?.full : "",
    rows:c ? list.filter(x=>x.places.some(p=>p.city===c && p.province===sido)) : list
  })).filter(g=>g.rows.length);
  const menu = new URLSearchParams();
  if (sido) menu.set("sido",sido);
  if (city) menu.set("sgg",city);
  if (query) menu.set("q",query);
  function go(province:string, district:string, search=query, replace=false) {
    const u=new URLSearchParams();
    if(province)u.set("sido",province);
    if(district)u.set("sgg",district);
    if(search)u.set("q",search);
    const href="/regions/jigu"+(u.size?"?"+u:"");
    if(replace)window.history.replaceState(null,"",href);
    else window.history.pushState(null,"",href);
  }
  const counts: [string,number][] = names.map(n=>[n,all.filter(x=>x.places.some(p=>p.province===n)).length]);
  const showMap=view==="map" && results.length>0;
  return <>
    <Choice label="시·도 · 지구 수" value={sido || "전국"}
      options={[["전국",all.length],...counts]} select={name=>go(name==="전국"?"":name,"")}/>
    {sido && places.some(p=>p.full!==p.city) &&
      <Choice label="시·군·구 · 지구 수" value={city || "전체"}
        options={[["전체",local.length],...cities.map((c):[string,number]=>[c,local.filter(x=>x.places.some(p=>p.province===sido&&p.city===c)).length])]}
        select={name=>go(sido,name==="전체"?"":name)}/>}
    <div className="mt-5 flex items-center gap-2 rounded-xl border border-[var(--ko-border)] bg-surface px-4 focus-within:border-accent">
      <svg width="20" height="20" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-muted">
        <circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>
      </svg>
      <input type="search" aria-label="지구 검색" defaultValue={query}
        onChange={e=>go(sido,city,e.target.value,true)} className="h-12 min-w-0 flex-1 bg-transparent text-base outline-none"
        placeholder="지구명, 원사업명, 시·군·구 검색"/>
    </div>
    <div className="mt-3 space-y-1 text-sm leading-6 text-muted">
      {!sido && !term && !showMap && <p>단지 5곳 이상인 지구를 먼저 보여 드려요. 지역을 고르거나 검색하면 작은 지구도 볼 수 있어요.</p>}
      {sido && <p>여러 지역에 걸친 지구는 각 지역에 표시하고 합계에서는 한 번만 세요.</p>}
      {nationwide && list.length>0 && <p role="status">선택한 지역에 일치하는 지구가 없어 전국 결과를 보여 드려요.</p>}
    </div>
    <div className="mt-4 flex gap-1 rounded-xl border border-[var(--ko-border)] p-1" role="group" aria-label="지구 표시 방식">
      {["목록","지도로 보기"].map((label,i)=><button type="button" key={label} aria-pressed={Number(showMap)===i}
        className="min-h-10 flex-1 rounded-lg text-sm font-semibold text-muted aria-pressed:bg-[var(--ko-accent-soft)] aria-pressed:text-accent"
        onClick={()=>i ? openMap():setView("list")}>{label}</button>)}
    </div>
    {view==="error" && <p role="status" className="mt-3 text-sm text-muted">지도를 불러오지 못해 목록을 보여 드려요.</p>}
    <div className="mb-3 mt-5 flex flex-wrap items-center justify-between gap-2">
      <h2 aria-live="polite" className="text-lg font-bold">{showMap ? "지도 대상" : term ? "검색 결과" : sido ? "선택 지역" : "주요 지구"} {showMap ? results.length:list.length}개</h2>
      <span className="text-xs text-muted">부산 해운대1,2 · 경계 자료 준비 중</span>
    </div>
    {!list.length && <p role="status" className="py-6 text-sm text-muted">전국에 일치하는 지구가 없어요. 다른 이름으로 검색해 보세요.</p>}
    {showMap ? MapPanel ?
      <MapBoundary failed={failed}><MapPanel key={menu.toString()} items={results} nationwide={(!sido || nationwide) && !term} params={menu.toString()} choose={name=>go(name,"")} fallback={failed}/></MapBoundary>
      : <p role="status" className="py-5">지도를 준비하고 있어요.</p> : groups.map(group=><section key={group.name} className="mb-6">
      {!!group.name && <h3 className="mb-3 mt-6 font-bold">{group.name} <span className="text-sm text-muted">{group.rows.length}개</span></h3>}
      <ul className="grid gap-3 sm:grid-cols-2">
        {group.rows.map(x=><li key={x.key}>
          <a data-area={x.key} className="block h-full rounded-2xl border border-[var(--ko-border)] bg-surface p-4 hover:border-accent"
            href={areaHref(x.key,menu.toString())}>
            {(!group.name || x.places.length>1) && <p className="break-keep text-xs leading-5 text-muted">{x.region}</p>}
            <div className="my-1 flex items-start justify-between gap-2">
              <h4 className="min-w-0 break-words text-lg font-bold">{x.label}</h4>
              <span className="shrink-0 rounded-lg bg-[var(--ko-accent-soft)] px-2 py-1 text-sm font-semibold text-accent">{x.count}곳</span>
            </div>
            {x.origin && x.origin!==x.label && <p className="break-words text-xs leading-5 text-muted">원사업명 · {x.origin}</p>}
            <Summary item={x}/>
          </a>
        </li>)}
      </ul>
    </section>)}
  </>;
}
