import { calculationScope } from "../lib/koaptix/detailPublication";
import type { ReactNode } from "react";
import type { Estimate } from "../lib/koaptix/estimatedPublication.server";
export function EstimateSummary({row, children}: {row: Estimate; children?: ReactNode}) {
  const scope = calculationScope(row.totalHouseholds, row.sale);
  return <section aria-label="별도 추정" className="my-4 rounded-xl border border-[var(--ko-border)] bg-surface p-4">
    <p className="font-semibold text-ink">{row.twoCoverage === undefined ? <>일부 면적 추정 포함 · 분양 세대의 {row.coverage.toLocaleString("ko-KR",{maximumFractionDigits:2})}% 가격 확인</> : <>일부 면적은 최근 거래 2건으로 계산<br/>3건 확인 비율 {row.coverage.toFixed(2)}% · 2건 포함 비율 {row.twoCoverage.toFixed(2)}%</>}</p>
    <p className="mt-2 text-lg tabular-nums">{row.krw.toLocaleString("ko-KR")}원</p>
    <p className="mt-1 text-caption text-muted">{row.date} 기준 · {scope ?? `분양 ${row.sale.toLocaleString("ko-KR")}세대 기준`} · {row.confirmed.toLocaleString("ko-KR")}세대 3건 확인{row.twoCoverage === undefined && <> · {row.method}</>}</p>
    <p className="mt-2 text-sm leading-6" data-testid="current-exclusion">
      공식 순위 미포함 · 거래 3건 이상으로 가격을 확인한 분양 세대 비율이 공식 기준인 95%에 미치지 못했어요.
    </p>
    {children}
    <a className="mt-2 inline-block text-control text-accent" href="/ranking/estimates">별도 추정 목록 보기</a>
  </section>;
}
