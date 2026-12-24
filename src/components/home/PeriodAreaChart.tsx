"use client";
import { useEffect, useState } from "react";
import { useInitialReadPending, usePublicationRefreshKey } from "./PublicationAutoRefresh";
import { holdReasons, periodNames, type AreaPeriod, type AreaSeries } from "../../lib/koaptix/areaHistoryChart";

const tabs = [["weekly","주"],["monthly","월"],["yearly","년"]] as const;
const won = (v:number) => v.toLocaleString("ko-KR")+"원";
export function PeriodAreaChart({complexId, eventId}:{complexId:string; eventId?:unknown}) {
  const edition=usePublicationRefreshKey();
  // A tab can learn the new publication before its server-rendered header refreshes.
  // Keep the existing pending state until both parts reference the same event.
  const pendingEdition = useInitialReadPending() || Boolean(typeof eventId === "string" && eventId && edition && edition.split(":")[2] !== eventId);
  const [period,setPeriod]=useState<AreaPeriod>("monthly");
  const key=[complexId,edition,period].join("/");
  const [state,setState]=useState<{key:string; data:AreaSeries|null; error:boolean}>();
  useEffect(()=>{
    if (pendingEdition) return;
    const controller=new AbortController();
    const query=new URLSearchParams({complexId,mode:period,range:"since-base",source:"area-v2"});
    fetch("/api/complex-history?"+query,{signal:controller.signal,cache:"no-store"})
      .then(async r=>{if(!r.ok) throw Error("history");return r.json();})
      .then(result=>{if(!controller.signal.aborted) setState({key,data:result.series[complexId]??null,error:false});})
      .catch(()=>{if(!controller.signal.aborted) setState({key,data:null,error:true});});
    return ()=>controller.abort();
  },[complexId,key,period,pendingEdition]);
  return <section aria-label="면적군별 추정 시가총액" className="my-4 min-w-0 rounded-2xl border border-[var(--ko-border)] bg-surface p-4">
    <div className="flex flex-wrap items-center justify-between gap-3"><h4 className="text-lg font-semibold text-ink">추정 시가총액</h4>
      <div role="group" aria-label="시총 차트 표시 단위" className="inline-flex rounded-xl border border-[var(--ko-border)] p-1">
      {tabs.map(([mode,label])=><button key={mode} type="button" aria-pressed={period===mode} onClick={()=>setPeriod(mode)}
        className={"min-h-10 min-w-11 rounded-lg px-3 font-semibold "+(period===mode?"bg-[var(--ko-accent-soft)] text-accent":"text-muted")}>{label}</button>)}</div></div>
    {pendingEdition || state?.key!==key ? <p role="status">기록을 확인하고 있어요.</p> : state.data ?
      <PeriodPlot key={key} series={state.data} period={period}/> :
      <p role="status">{state.error?"시가총액을 불러오지 못했어요.":"현재 공표판과 대조한 면적군별 기록이 없어요."}</p>}
  </section>;
}

export function PeriodPlot({series:s,period}:{series:AreaSeries; period:AreaPeriod}) {
  const [active,setActive]=useState<number|null>(null);
  const [showPub,setPub]=useState(false);
  const {dates,values}=s;
  if(!dates.length) return <p>확인된 기준일이 없어요.</p>;
  const ranges=s.reviewRanges??{}, notes=s.basketNotes??{};
  const pub=s.publicationPoint;

  const label=pub ? pub.date+" 당시 공표액 "+won(pub.won)+" · "+pub.note : "";
  const max=Math.max(1,pub?.won??0,...values.map(v=>v??0),...Object.values(ranges).map(r=>r.high));
  const unit = max >= 1e12 ? {name:"조 원", won:1e12} : {name:"억 원", won:1e8};
  const targetStep = max / unit.won / 5;
  const magnitude = 10 ** Math.floor(Math.log10(targetStep));
  const step = ([1, 2, 2.5, 5, 10].find(n => n * magnitude >= targetStep) ?? 10) * magnitude;
  const intervals = Math.ceil(max / unit.won / step);
  const yTicks = Array.from({length:intervals+1}, (_,i) => i * step);
  const top = intervals * step * unit.won;
  const left=57,right=492,bottom=153,upper=15;
  const time=dates.map(Date.parse);
  const x=(i:number)=>left+(right-left)*(time[i]-time[0])/Math.max(1,time[time.length-1]-time[0]);
  const y=(v:number)=>bottom-(bottom-upper)*v/top;
  const pubX=pub?left+(right-left)*(Date.parse(pub.date)-time[0])/Math.max(1,time[time.length-1]-time[0]):0;
  const basis=s.estimateBasis;
  function basisText(d: string) {
    if (!basis) return "";
    if (d === basis.date) return "3건 확인 "+basis.coverage.toFixed(2)+"%"+(basis.twoCoverage == null ? " · 인접 면적 보간" : " · 2건 포함 "+basis.twoCoverage.toFixed(2)+"%");
    return s.reasons?.[d] === "PARTIAL_ESTIMATE" ? "일부 면적 보간" : "3건 확인 95% 이상";
  }
  const status=(i:number)=>{
    const d=dates[i],r=ranges[d],v=values[i];
    if(v===null && pub?.date===d && s.reasons?.[d]==="NOT_PUBLISHED")
      return pub.note==="당시 공표액과 재계산액이 달라 주간 추이값은 확인 중이에요." ? pub.note : "주간 추이값은 확인 중이에요. 당시 공표액은 ◇로 볼 수 있어요.";
    const valueText=r?won(r.low)+" ~ "+won(r.high)+" · 이전 표시액 "+won(r.previous):v===null?(holdReasons[s.reasons?.[d]??""]??"해당 기준일의 산정 근거를 확인 중이에요."):won(v)+(basis && pub?.date!==d ? " · "+basisText(d) : "")+(s.priceLabels?.[d]?.length ? " · "+s.priceLabels[d].join(" · ") : "");
    return s.stockNotes?.[d] ? valueText+" · "+s.stockNotes[d] : valueText;
  };
  const ticks=Array.from(new Set([0,Math.floor((dates.length-1)/2),dates.length-1]));
  const name=periodNames[period];
  return <div data-area-period={period}>
    {s.previousChart && <p data-previous-chart={s.previousChart} role="status" className="mt-2 text-sm text-ink">
      {dates.at(-1)} 기준 {s.previousChart === "review" ? "과거 기록이에요." : "별도 추정치예요."} 새 판 계산은 아직 반영되지 않았어요.
    </p>}
    {s.revisionNotice && <p data-revision-summary className="mt-2 text-sm text-muted">과거 신고를 보완해 차트를 다시 계산했어요.</p>}
    <p className="mt-4 text-xs text-muted">시가총액 ({unit.name})</p>
    <svg viewBox="0 0 500 184" width="100%" role="group" aria-label={name+" 시가총액 차트"} tabIndex={0}
      onKeyDown={e=>{if(e.key==="ArrowLeft"||e.key==="ArrowRight"){e.preventDefault();setPub(false);setActive(i=>Math.max(0,Math.min(dates.length-1,(i??dates.length-1)+(e.key==="ArrowLeft"?-1:1))));}}}
      onPointerMove={e=>selectPoint(e)} onPointerDown={e=>selectPoint(e)} className="block w-full rounded-lg text-accent outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
      {yTicks.map(tick=>{const v=tick*unit.won;return <g key={tick} data-axis-amount={v}><line x1={left} x2={right} y1={y(v)} y2={y(v)} stroke="currentColor" opacity=".18"/>
        <text x={left-6} y={y(v)+4} textAnchor="end" fontSize="15" fill="currentColor">{Number(tick.toPrecision(8)).toLocaleString("ko-KR", {maximumFractionDigits:8})}</text></g>;})}
      {ticks.map((i,j)=><text key={i} data-axis-date={dates[i]} x={x(i)} y="177" textAnchor={j===0?"start":j===ticks.length-1?"end":"middle"} fontSize="15" fill="currentColor">{dates[i]}</text>)}
      {values.map((v,i)=>v===null?null:<g key={dates[i]}>
        {i>0 && values[i-1]!==null && !s.cuts.includes(dates[i]) && <line x1={x(i-1)} x2={x(i)} y1={y(values[i-1]!)} y2={y(v)} stroke="currentColor" strokeWidth="2" strokeDasharray={ranges[dates[i]]||ranges[dates[i-1]]?"3 3":undefined}/>}
        {ranges[dates[i]] && <line x1={x(i)} x2={x(i)} y1={y(ranges[dates[i]].low)} y2={y(ranges[dates[i]].high)} stroke="currentColor" strokeWidth="3"/>}
        <circle data-date={dates[i]} cx={x(i)} cy={y(v)} r={dates.length<5?4:2} fill={ranges[dates[i]]?"white":"currentColor"} stroke="currentColor"><title>{dates[i]+" · "+status(i)}</title></circle></g>)}
      {pub && <g data-published={pub.date} aria-label={label} onPointerDown={e=>{e.stopPropagation();setPub(true);}} onPointerMove={e=>{e.stopPropagation();setPub(true);}}>
        <title>{label}</title>
        <path d="M0 -5L5 0L0 5L-5 0Z" transform={"translate("+pubX+","+y(pub.won)+")"} fill="none" pointerEvents="all" stroke="var(--ko-ink,currentColor)" strokeWidth="1.8"/>
      </g>}
      {!showPub && active!==null && <line x1={x(active)} x2={x(active)} y1={upper} y2={bottom} stroke="currentColor" strokeDasharray="4 3"/>}
    </svg>
    <output aria-live="polite" className="block min-h-7 text-sm font-semibold text-ink">{showPub?label:active===null?(period==="monthly"&&Object.values(s.reasons??{}).includes("LOW_TRADES")?"빈 달을 선택하면 계산하지 않은 이유를 볼 수 있어요.":"점을 선택하면 기준일과 원 단위 금액을 볼 수 있어요."):dates[active]+" · "+status(active)}</output>
    {pub && <button data-prior={pub.date} type="button" aria-pressed={showPub} onClick={()=>setPub(v=>!v)} className="min-h-11 text-left text-sm font-semibold text-accent">◇ {pub.date} 당시 공표액 {won(pub.won)}</button>}
    {s.stockRule && <p className="mt-2 text-sm text-muted">{s.stockRule}</p>}
    {Object.entries(s.stockNotes??{}).map(([day,note])=><p key={day} className="mt-1 text-sm text-muted">{day} · {note}</p>)}
    <details data-revision-method>
      <summary className="cursor-pointer py-2 text-sm">{s.revisionNotice ? "차트 계산 기준과 보완 내용" : "차트 계산 기준"}</summary>
      {s.revisionNotice && <p className="text-sm text-muted">{s.revisionNotice}</p>}
      <p className="mt-2 text-sm text-muted">{s.policy==="retro"?"현재 세대 구성 기준 추정":"해당 시점의 세대 구성 기준"} · {basis ? "별도 추정 · "+basis.date+" 기준 "+basisText(basis.date) : "가격 확인 세대 95% 이상"}{s.estimatedRent?" · 임대 세대 배분 추정 포함":""}</p>
      {Object.keys(ranges).length>0 && <p className="text-sm text-muted">빈 원과 점선은 이전 표시액이에요. 확인 중인 금액 범위는 표에서 함께 볼 수 있어요.</p>}
      {Object.keys(notes).length>0 && <p className="text-sm text-muted">거래 수가 달라진 기준일은 표에 함께 표시했어요.</p>}
    </details>
    <details><summary className="cursor-pointer py-2 text-sm">{name} 금액과 확인 상태</summary>
      <table className="w-full text-sm"><thead><tr><th scope="col">기준일</th><th scope="col">추정 시가총액</th></tr></thead>
      <tbody>{pub && <tr data-publication={pub.date}><th scope="row">{pub.date} 공표</th><td>{label}</td></tr>}{dates.map((d,i)=><tr key={d}><th scope="row">{d}</th><td>{status(i)}{notes[d] && <small className="block">변동 기여가 가장 큰 면적군의 대표가격 · 직전 {notes[d].before}건, 이번 {notes[d].after}건</small>}</td></tr>)}</tbody></table>
    </details></div>;

  function selectPoint(e:React.PointerEvent<SVGSVGElement>) {
    const svg=e.currentTarget, scale=svg.getScreenCTM();
    if(!scale) return;
    const point=svg.createSVGPoint();point.x=e.clientX;point.y=e.clientY;
    const px=point.matrixTransform(scale.inverse()).x;
    let hit=0;for(let i=1;i<dates.length;i++) if(Math.abs(x(i)-px)<Math.abs(x(hit)-px)) hit=i;
    setPub(false);setActive(hit);
  }
}
