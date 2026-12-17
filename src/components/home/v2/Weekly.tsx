"use client";

import { useState, type PointerEvent } from "react";

type Series = { date: string; points: number[]; pairs: number };
const fmt = new Intl.NumberFormat("ko-KR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const at = (end: string, offset: number) => new Date(Date.parse(end) + offset * 604800000).toISOString().slice(0, 10);

export function Weekly({ data }: { data: Series | null }) {
  const [cursor, setCursor] = useState<number | null>(null);
  if (!data) return <aside className="wk-card wk-wait" role="status"><strong>전국 KOAPTIX 지수 · 시범</strong>현재 공표판의 지수를 확인하고 있어요.</aside>;
  const { date, points } = data;
  const last = points.length - 1;
  const now = points[last];
  const low = Math.min(1000, ...points);
  const high = Math.max(1000, ...points);
  const x = (i: number) => 4 + 392 * i / last;
  const y = (v: number) => 86 - (v - low) * 76 / Math.max(1, high - low);
  const trace = points.map((v, i) => x(i).toFixed(2) + "," + y(v).toFixed(2));
  const pct = (n: number) => {
    const p = (now / points[last - n] - 1) * 100;
    return (p > 0 ? "+" : "") + p.toFixed(2) + "%";
  };
  const active = cursor ?? last;
  const years = points.map((_, i) => i).filter(i =>
    i === 0 || at(date, i-last).slice(0,4) !== at(date, i-last-1).slice(0,4));
  const ticks = years.filter(i => last - i >= last * .06);
  function select(e: PointerEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    setCursor(Math.max(0, Math.min(last, Math.round(((e.clientX - rect.left) / rect.width * 400 - 4) * last / 392))));
  }
  return <aside className="wk-card" aria-label="전국 KOAPTIX 시범 지수">
    <div className="wk-label"><strong>KOAPTIX 지수 <span>시범</span></strong><a href="#index">계산 방법 ↘</a></div>
    <div className="wk-value"><strong>{fmt.format(now)}</strong><span>{date} 기준 · 잠정</span></div>
    <div className="wk-plot" aria-description="좌우 방향키로 주간 값을 비교할 수 있어요." role="slider" tabIndex={0} aria-label="주간 지수 추이" aria-valuemin={0} aria-valuemax={last} aria-valuenow={active}
      aria-valuetext={at(date, active - last) + " " + fmt.format(points[active])}
      onPointerDown={select} onPointerMove={select} onPointerLeave={e => { if (e.pointerType === "mouse") setCursor(null); }}
      onBlur={() => setCursor(null)} onKeyDown={e => {
        const pick: Record<string, number> = { Home: 0, End: last, ArrowLeft: Math.max(0,active-1), ArrowRight: Math.min(last,active+1) };
        if (e.key in pick) { e.preventDefault(); setCursor(pick[e.key]); }
        else if (e.key === "Escape") setCursor(null);
      }}>
      <svg aria-hidden="true" viewBox="0 0 400 110" preserveAspectRatio="none">
        <defs><linearGradient id="wk-flow" x1="0" y1="0" x2="0" y2="1"><stop stopColor="currentColor" stopOpacity=".22"/><stop offset="1" stopColor="currentColor" stopOpacity="0"/></linearGradient></defs>
        <polygon points={trace.join(" ") + " 396,94 4,94"} fill="url(#wk-flow)"/>
        {ticks.slice(1).map(n => <path key={n} d={"M"+x(n)+" 8v80"} stroke="var(--ko-border)" strokeDasharray="2 4"/>)}
        <path d={"M4 "+y(1000)+"h392"} stroke="var(--ko-muted)" strokeDasharray="4 3" opacity=".8"/>
        <polyline points={trace.slice(0,last-4).join(" ")} stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" fill="none"/>
        <polyline points={trace.slice(last-5).join(" ")} stroke="currentColor" strokeWidth="2.5" strokeDasharray="3 2" fill="none"/>
        {cursor !== null && <path d={"M"+x(active)+" 4v86"} stroke="var(--ko-muted)"/>}
        <circle cx={x(active)} cy={y(points[active])} r="4" fill="currentColor"/>
      </svg>
      <span className="wk-base" style={{top: y(1000)/1.1+"%"}}>1,000</span>
      <div className="wk-years">{ticks.map(n => <span key={n} style={{left:x(n)/4+"%"}}>{at(date,n-last).slice(0,4)}</span>)}</div>
      {cursor !== null && <output style={{left:Math.max(27,Math.min(73,x(active)/4))+"%"}}>{at(date,active-last)} · {fmt.format(points[active])}</output>}
    </div>
    <dl>{[["4주",pct(4)],["1년",pct(52)],["2024년 이후",pct(last)]].map(([k,v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
  </aside>;
}
