"use client";

import { useState, type MouseEvent } from "react";
import { formatSaleAmount } from "../lib/koaptix/salePresentation";

export type ContractPoint = { day: string; price: number; contracts: number };

type Props = { points: ContractPoint[]; area: string; count: number };

export function ContractPricePoints({ points, area, count }: Props) {
  const [selected, setSelected] = useState("");
  // The server supplies distinct date/price pairs, newest date first.
  const first = points[points.length - 1].day;
  const last = points[0].day;
  const start = Date.parse(first);
  const span = Date.parse(last) - start;
  const low = Math.min(...points.map(point => point.price));
  const high = Math.max(...points.map(point => point.price));
  const dots = points.map(({ day, price, contracts }) => ({
    key: day + "/" + price,
    label: `${day} · ${formatSaleAmount(price)} · ${contracts}건`,
    x: (Date.parse(day) - start) / span,
    y: high === low ? 0.5 : (high - price) / (high - low),
  }));

  function pickNearest(event: MouseEvent<HTMLDivElement>) {
    const marker = event.target instanceof HTMLElement ? event.target.dataset.contractPoint : undefined;
    if (marker) {
      setSelected(marker);
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    let closest: string | undefined;
    let distance = 24;
    for (const dot of dots) {
      const delta = Math.hypot(x - dot.x * rect.width, y - dot.y * rect.height);
      if (delta <= distance) {
        distance = delta;
        closest = dot.key;
      }
    }
    if (closest !== undefined) setSelected(closest);
  }

  return <>
    <div role="img" aria-label={`${first}부터 ${last}까지 전용 ${area}㎡ 계약 ${count}건. 최저 ${formatSaleAmount(low)}, 최고 ${formatSaleAmount(high)}.`}
      className="mt-4 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-2 text-xs tabular-nums text-muted">
      <div aria-hidden="true" className={high === low ? "flex items-center justify-end" : "flex flex-col items-end justify-between"}>
        <span>{formatSaleAmount(high)}</span>{high !== low && <span>{formatSaleAmount(low)}</span>}
      </div>
      <div aria-hidden="true" onClick={pickNearest} className="relative mx-1 my-1 h-28 cursor-crosshair border-y border-dashed border-[var(--ko-border)]">
        {dots.map(dot => <span key={dot.key} data-contract-point={dot.key} title={dot.label}
          className={`absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--ko-accent)]${dot.key === selected ? " z-10 ring-2 ring-current ring-offset-2" : ""}`}
          style={{left: dot.x * 100 + "%", top: dot.y * 100 + "%"}} />)}
      </div>
      <div aria-hidden="true" className="col-start-2 flex justify-between"><time dateTime={first}>{first}</time><time dateTime={last}>{last}</time></div>
    </div>
    <label className="mt-4 grid gap-1 text-sm font-semibold">
      거래일·금액 확인
      <select value={selected} onChange={event => setSelected(event.target.value)}
        className="min-h-11 w-full min-w-0 rounded-lg border border-[var(--ko-border)] bg-surface px-2 text-base font-normal tabular-nums text-ink">
        <option value="">차트의 점이나 목록에서 선택</option>
        {dots.map(dot => <option key={dot.key} value={dot.key}>{dot.label}</option>)}
      </select>
    </label>
  </>;
}
