"use client";

import { useState } from "react";
import { formatKrw, formatKrwCompact } from "../lib/formatters";
import type { PublishedAmountPeer } from "../lib/koaptix/publishedAmountPeers.server";

type Scope = "regional" | "other";
type Props = { regionLabel: string; regional: PublishedAmountPeer[]; other: PublishedAmountPeer[]; target: number };
const scopes = [["regional", "해당 지역 내"], ["other", "전국 다른 지역"]] as const;

export function PublishedAmountPeerList({ regionLabel, regional, other, target }: Props) {
  const [scope, setScope] = useState<Scope>("regional");
  const rows = scope === "regional" ? regional : other;
  const comparisonRegion = scope === "regional" ? regionLabel : `${regionLabel} 외 지역`;
  return <>
    <div role="group" aria-label="금액 비교 지역" className="mt-3 flex flex-wrap gap-2">
      {scopes.map(([key, label]) => <button type="button" key={key} aria-pressed={scope === key}
        aria-controls="amount-peer-results" onClick={() => setScope(key)}
        className={`min-h-11 rounded-lg border px-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 ${scope === key
          ? "border-[var(--ko-accent)] bg-[var(--ko-accent-soft)] text-accent"
          : "border-[var(--ko-border)] bg-surface text-muted hover:text-ink"}`}>{label}</button>)}
    </div>
    <div id="amount-peer-results" aria-live="polite">
      {rows.length ? <>
        <p className="my-3 text-sm text-muted">{comparisonRegion}에서 금액 차이가 작은 순서예요.</p>
        <ul aria-label={`${comparisonRegion} 공표 단지`}>
          {rows.map(row => <li key={row.id} className="border-t border-[var(--ko-border)]">
            <a href={row.href} className="flex min-h-12 flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-3 hover:text-accent">
              <span className="min-w-0"><strong className="break-words">{row.name}</strong>{" "}
                <span className="text-caption text-muted">{row.location}</span>
                <span className="mt-1 block text-caption text-muted">{row.regionLabel} {row.rank.toLocaleString("ko-KR")}위 · <time dateTime={row.asOf}>{row.asOf}</time> 기준</span>
              </span>
              <span className="text-right tabular-nums"><data className="font-semibold" value={row.amountKrw} title={formatKrw(row.amountKrw)}>{formatKrwCompact(row.amountKrw)}</data>
                <span className="mt-1 block text-caption text-muted">{row.amountKrw === target ? "같은 금액" : `차이 ${formatKrwCompact(Math.abs(row.amountKrw - target))}`}</span>
              </span>
            </a>
          </li>)}
        </ul>
      </> : <p className="mt-3 text-sm text-muted">{comparisonRegion}에서 금액을 비교할 수 있는 공표 단지를 아직 찾지 못했어요.</p>}
    </div>
  </>;
}
