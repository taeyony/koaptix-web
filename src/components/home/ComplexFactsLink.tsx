import { useId } from "react";
import { formatSaleAmount, latestSaleCaption } from "../../lib/koaptix/salePresentation";
import type { DiscoveryCandidate } from "../../lib/koaptix/types";
type Props = {
  id: string;
  name: string;
  location: string;
  testId?: string;
  landing?: boolean;
  hasSales?: boolean;
  summary?: DiscoveryCandidate;
};

export function ComplexFactsLink({id, name, location, testId, landing, hasSales, summary}: Props) {
  const saleId = useId();
  const sale = summary?.saleSummary;
  const amount = sale && formatSaleAmount(sale.low) + (sale.low !== sale.high ? " ~ " + formatSaleAmount(sale.high) : "");
  const cutoff = sale && latestSaleCaption(sale.asOf);
  return <a href={summary?.estimatedCoverage !== undefined ? `/complex/${encodeURIComponent(id)}` : `/complex/${encodeURIComponent(id)}/facts`}
    aria-label={`${location} ${name} 단지 상세`} data-complex-id={id}
    aria-describedby={sale ? saleId : undefined}
    data-testid={testId} data-result-kind={landing ? "discovery" : undefined}
    className="flex min-h-11 w-full items-center justify-between gap-3 border-b border-[var(--ko-border)] py-3 text-left hover:text-accent focus-visible:outline-accent">
    <span className="min-w-0"><strong className="block">{name}</strong>
      <span className="block text-caption text-muted">{location}</span>
      {summary?.estimatedCoverage !== undefined && <span className="inline-block rounded border border-[var(--ko-border)] px-2 text-caption text-accent">별도 추정 · {summary.estimatedCoverage.toLocaleString("ko-KR",{maximumFractionDigits:2})}% 가격 확인</span>}
      {summary?.nationalRankNote && <span className="block text-caption">{summary.nationalRankNote}</span>}
      {summary && <span id={saleId} className="block break-keep text-caption">{sale ? <>
        <span className="block text-muted">{cutoff}</span>
        {sale.date} 계약 · {amount}
      </> : "최근 매매가 확인 중"}</span>}</span>
    <span className="shrink-0 text-control font-semibold text-accent">{hasSales ? "실거래 상세" : "단지 상세"} ↗</span>
  </a>;
}
