"use client";
import { useEffect, useState } from "react";
import { usePublicationRefreshKey } from "./PublicationAutoRefresh";

import type { MonthlyReview } from "../../lib/koaptix/areaHistoryReview";

type Series = Partial<MonthlyReview> & {dates:string[]; values:(number|null)[]; policy:"strict"|"retro"; cuts:string[]; estimatedRent:boolean};
export function AreaMonthlyChart({complexId}: {complexId:string}) {
  const edition=usePublicationRefreshKey();
  const [state,setState]=useState<{key:string; series:Series|null; error:boolean} | null>(null);
  const key=complexId+"@"+edition;
  useEffect(()=>{
    const controller=new AbortController();
    const query=new URLSearchParams({complexId,range:"since-base",mode:"monthly",source:"area-v2"});
    fetch("/api/complex-history?"+query,{cache:"no-store",signal:controller.signal})
      .then(async r=>{if(!r.ok) throw Error("Unavailable"); return r.json();})
      .then(r=>{if(!controller.signal.aborted) setState({key,series:r.series[complexId]??null,error:false});})
      .catch(()=>{if(!controller.signal.aborted) setState({key,series:null,error:true});});
    return ()=>controller.abort();
  },[complexId,key]);
  if (state?.key!==key) return <p role="status">월별 시가총액을 확인하고 있어요.</p>;
  if (!state.series) return <p role="status">{state.error?"월별 시가총액을 불러오지 못했어요.":"현재 공표판과 대조한 면적군별 월간 기록이 없어요."}</p>;
  return <AreaMonthlyPlot series={state.series} />;
}

export function AreaMonthlyPlot({series}: {series:Series}) {
  const {dates,values,policy,cuts}=series;
  const ranges=series.reviewRanges ?? {};
  const notes=series.basketNotes ?? {};
  const high=Math.max(...values.map(v=>v??0),...Object.values(ranges).map(r=>r.high),1);
  const won=(n:number)=>n.toLocaleString("ko-KR")+"원";
  const x=(i:number)=>8+i*284/Math.max(1,dates.length-1);
  const y=(n:number)=>84-76*n/high;
  return <section aria-label="면적군별 월간 추정 시가총액" className="my-4">
    <h4 className="font-semibold">면적군별 월간 추정 시가총액</h4>
    <p className="text-sm text-muted">{policy==="retro"?"현재 세대 구성 기준 추정":"해당 월의 세대 구성이 확인된 기록"} · 가격 확인 세대 95% 이상{series.estimatedRent ? " · 임대 세대 배분 추정 포함" : ""}</p>
    {Object.keys(ranges).length>0 && <p className="text-sm">신고의 건축년도와 등록 원문이 다른 달은 가능한 금액 범위와 이전 표시액을 함께 보여드려요. 빈 원과 점선은 이전 표시액입니다.</p>}
    {Object.keys(notes).length>0 && <p className="text-sm">일부 달은 최근 거래 몇 건이 바뀌면서 추정액이 크게 달라졌어요. 해당 월의 표에서 계산에 쓰인 거래 수를 확인할 수 있어요.</p>}
    <svg viewBox="0 0 300 94" role="img" aria-label={"월별 시가총액. "+dates[0]+"부터 "+dates.at(-1)+"까지. 금액은 아래 표에서 확인할 수 있어요."} className="w-full text-accent">
      {values.map((n,i)=>n===null?null:<g key={dates[i]}>
        {i>0 && values[i-1]!==null && !cuts.includes(dates[i]) && <line x1={x(i-1)} y1={y(values[i-1]!)} x2={x(i)} y2={y(n)} stroke="currentColor" strokeWidth="1.5" strokeDasharray={ranges[dates[i]] || ranges[dates[i-1]] ? "3 3" : undefined}/>}
        {ranges[dates[i]] && <line x1={x(i)} x2={x(i)} y1={y(ranges[dates[i]].low)} y2={y(ranges[dates[i]].high)} stroke="currentColor" strokeWidth="3"><title>{[dates[i], won(ranges[dates[i]].low)+" ~ "+won(ranges[dates[i]].high)].join(" · ")}</title></line>}
        <circle cx={x(i)} cy={y(n)} r="1.9" stroke="currentColor" fill={ranges[dates[i]]?"white":"currentColor"}><title>{[dates[i], (ranges[dates[i]]?"이전 표시액 ":"")+won(n)].join(" · ")}</title></circle>
      </g>)}
    </svg>
    <details><summary className="cursor-pointer">월별 금액과 확인 상태</summary>
      <table className="w-full text-sm"><thead><tr><th scope="col">기준일</th><th scope="col">추정 시가총액</th></tr></thead>
      <tbody>{dates.map((d,i)=><tr key={d}><th scope="row">{d}</th><td>{ranges[d]?<>{won(ranges[d].low)} ~ {won(ranges[d].high)}<br/>이전 표시액 {won(ranges[d].previous)}</>:values[i]===null?"근거 확인 중":won(values[i]!)}
          {notes[d] && <small className="block">변동 기여가 가장 큰 면적군의 대표가격 · 직전 {notes[d].before}건, 이번 {notes[d].after}건</small>}</td></tr>)}</tbody></table>
    </details>
  </section>;
}

