"use client";

import { useEffect, useRef, useState } from "react";
import current from "../../../lib/weekly/current.json";
import { difference, pick, historyKey, type Prices, type Visit } from "../../../lib/weekly/compare";
import type { MyHomeBoard } from "../../../lib/koaptix/myHomeRanking";

function same(date:string, event:string, generation:string, version:number) {
  return current.date===date && current.event===event && current.generation===generation && current.version===version;
}

let catalog:Promise<Prices>|undefined;
async function loadAll() {
  // Exactly one shared public URL. Never encode an ID, a list, a date of visit or a referrer.
  const res=await fetch(current.path,{credentials:"omit",referrerPolicy:"no-referrer",redirect:"error"});
  if (!res.ok) throw Error();
  const bytes=await res.arrayBuffer();
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),x=>x.toString(16).padStart(2,"0")).join("");
  if (hash!==current.sha) throw Error();
  const {publication:p,rows}=JSON.parse(new TextDecoder().decode(bytes));
  if (!same(p.date,p.event,p.generation,p.version)) throw Error();
  return rows as Prices;
}

type Result={ ids:string; previous:Visit|null; now:Prices };
const pct=(x:number,y:number)=> (y>=x?"+":"−")+Math.abs((y-x)*100/x).toFixed(2)+"%";
const price=(n:number)=>{
  const eok=Math.round(n/1e8),jo=Math.floor(eok/10000);
  return eok===0?n.toLocaleString("ko-KR")+"원":(jo?jo+"조 ":"")+((eok%10000)?(eok%10000).toLocaleString("ko-KR")+"억":"")+" 원";
};
export default function WeeklySummary({ids,board,blocked,href}:{ids:string[];board:MyHomeBoard|null;blocked:boolean;href:string}) {
  const p=board?.publication;
  const valid=p?.universe_code==="KOREA_ALL" && same(p.snapshot_date,p.publication_event_id,p.generation_id,p.publication_version);
  const key=ids.join(",");
  const first=useRef<Visit|null|undefined>(undefined);
  const [result,setResult]=useState<Result|null>(null);
  const [error,setError]=useState(false);
  useEffect(()=>{
    if (!valid || blocked || !key) return;
    let stop=false;
    const keys=key.split(",");
    (catalog??=loadAll().catch(e=>{catalog=undefined;throw e;})).then(rows=>{
      if (stop) return;
      const raw=localStorage.getItem(historyKey);
      let prev:Visit|null=null;
      try {
        const z:Visit=JSON.parse(raw??"null");
        if (z && /^\d{4}-\d\d-\d\d$/.test(z.date) && typeof z.edition==="string" &&
            Number.isFinite(z.viewed) && z.rows) prev={...z,rows:pick(keys,z.rows)};
      } catch { /* discard unreadable local state */ }
      if (prev && (prev.date>current.date || (prev.date===current.date && prev.edition!==current.event))) throw Error();
      if (first.current===undefined) first.current=prev;
      else if (first.current) first.current={...first.current,rows:pick(keys,first.current.rows)};
      const now=pick(keys,rows);
      const visit:Visit={date:current.date,edition:current.event,viewed:Date.now(),rows:now};
      localStorage.setItem(historyKey,JSON.stringify(visit));
      setError(false);setResult({ids:key,now,previous:first.current});
    }).catch(()=>{if(!stop)setError(true);});
    return ()=>{stop=true;};
  },[valid,key,blocked]);
  const data=valid && !blocked && !error && result?.ids===key ? result : null;
  const last=data?.previous;
  const pairs=ids.flatMap(id=> {
    const before=last?.rows[id], after=data?.now[id];
    return before && after ? [{id,before,after,...difference(before,after)}] : [];
  });
  const changes=pairs.filter(c=>c.show);
  const title=blocked || error ? "자료나 저장 상태를 확인할 수 없어 비교를 쉬어요" :
    !valid ? "같은 기준일의 공식 순위를 기다리고 있어요" : !data ? "공식 금액을 비교하고 있어요" :
    !Object.keys(data.now).length ? "공식 금액을 확인한 관심 단지가 없어요" :
    !last ? "다음 방문부터 변화를 알려드려요" :
    !pairs.length ? "두 번 모두 공식 금액이 있는 단지가 없어요" :
    changes.length ? "지난 방문 뒤 바뀐 단지 "+changes.length+"곳" : "이번 주 변화 없음";
  return <section data-weekly="saved" aria-label="저장 단지 변경 요약" className="mt-4 mb-5 rounded-2xl border border-[var(--ko-border)] bg-[var(--ko-surface)] p-4 text-ink sm:p-6">
    <p className="text-sm font-semibold text-accent">관심 단지 {ids.length}곳{data && <> · {last && last.date!==current.date ? last.date.slice(5).replace("-","/")+" → " : ""}{current.date.slice(5).replace("-","/")} 기준{current.mock?" · 모의":""}</>}</p>
    <h2 className="mt-1 break-keep text-xl font-bold">{title}</h2>
    {changes.map(({id,before,after,town,amount})=><div key={id} className="mt-3 border-t border-[var(--ko-border)] pt-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 font-bold">
        <a className="break-all hover:underline" href={"/complex/"+id}>{after[0]}</a>
        <span className="text-accent">{amount ? "시총 "+pct(before[1],after[1]) : "동 순위 변동"}</span>
      </div>
      <p className="mt-1 flex flex-wrap gap-x-2 text-sm tabular-nums">{before[1]===after[1]?<span>{price(after[1])} · 금액 동일</span>:price(before[1])===price(after[1])?<span>{after[1].toLocaleString("ko-KR")}원</span>:<><span>{price(before[1])}</span><span>→ {price(after[1])}</span></>}</p>
      <p className="text-sm text-muted">{town && <b className="mr-3 text-ink">동 공식 {before[4]}위 → {after[4]}위</b>}전국 {before[2]}위{before[2]!==after[2] && " → "+after[2]+"위"}</p>
    </div>)}
    {pairs.length>0 && <p className="mt-2 break-keep text-sm text-muted">시총 1% 이상 또는 동 공식 순위 변동{ids.length>pairs.length && <span className="block">두 시점의 공식 금액이 없는 {ids.length-pairs.length}곳은 제외했어요.</span>}</p>}
    <a className="mt-2 inline-block py-2 text-sm font-bold text-accent" href={href}>이번 주 동네 변화 보기 →</a>
  </section>;
}
