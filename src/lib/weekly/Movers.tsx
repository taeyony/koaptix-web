"use client";
import {useState} from "react";
type Move={id:string;name:string;province:string;date1:number;date2:number;percent:number;rank:number};
type Scope={name:string;up:Move[];down:Move[]};
const eok=(won:number)=>(won/1e8).toLocaleString("ko-KR",{maximumFractionDigits:1})+"억";
export default function Movers({groups}:{groups:Scope[]}){
 const [area,setArea]=useState(0);
 const g=groups[area]??groups[0];
 return <section aria-label="공식 시총 변화" className="mt-5">
   <div className="flex flex-wrap items-center justify-between gap-2">
    <h2 className="text-lg font-bold">시총 변동률 상위 단지</h2>
    <select aria-label="변화 지역" className="rounded-lg border border-[var(--ko-border)] bg-[var(--ko-surface)] px-3 py-2 text-sm font-semibold" value={area} onChange={e=>setArea(Number(e.currentTarget.value))}>
     {groups.map((q,index)=><option key={q.name} value={index}>{q.name}</option>)}
    </select>
   </div>
   <p className="mt-2 text-sm leading-6 text-muted">두 주 모두 공식 순위에 든 단지 중 변동률 1% 이상만, 상승·하락 각각 최대 5곳을 표시해요. 시총은 확인한 세대 범위가 바뀌어도 달라집니다.</p>
   <p className="mt-1 text-sm leading-6 text-muted">최근 거래가 적은 단지는 거래 몇 건으로도 시총이 크게 달라질 수 있어요.</p>
   <div className="mt-3 grid gap-4 sm:grid-cols-2">
    {([["상승",g.up],["하락",g.down]] as const).map(([text,list])=><div key={text} className="rounded-2xl border border-[var(--ko-border)] bg-[var(--ko-surface)] p-4">
      <h3 className="font-bold">{text} · {list.length}곳</h3>
      {!list.length && <p className="mt-3 text-sm text-muted">이번 주 {g.name}에서 이 조건에 맞는 단지가 없어요.</p>}
      {list.map(r=><a data-move key={r.id} href={"/complex/"+r.id} className="mt-3 block border-t border-[var(--ko-border)] pt-3">
        <div className="flex items-start justify-between gap-2"><span className="break-all font-semibold">{r.name}</span>
        <b className="shrink-0 tabular-nums text-accent">{r.percent>0?"+":""}{r.percent.toFixed(2)}%</b></div>
        <p className="mt-1 text-sm text-muted">{r.province} · 전국 {r.rank.toLocaleString("ko-KR")}위</p>
        <p className="text-sm tabular-nums">{eok(r.date1)} → {eok(r.date2)} 원</p>
       </a>)}
    </div>)}
   </div>
 </section>;
}
