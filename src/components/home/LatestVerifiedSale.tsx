import { formatSaleAmount, latestSaleCaption, ARCHIVED_SALES_AS_OF, type LatestSaleDay } from "../../lib/koaptix/salePresentation";

type Props = {
  complexId: string;
  asOf?: string;
  confirmedOnly?: boolean;
  sale: LatestSaleDay | null;
  status?: "loading" | "error";
  historyHref?: string | null;
  showAreaComparisonLink?: boolean;
};

export function LatestVerifiedSale({complexId, sale, confirmedOnly, asOf = ARCHIVED_SALES_AS_OF, status, historyHref = `/complex/${encodeURIComponent(complexId)}/facts#sales-heading`, showAreaComparisonLink = false}: Props) {
  const amount = sale ? formatSaleAmount(sale.minPriceManwon) +
    (sale.minPriceManwon !== sale.maxPriceManwon ? " ~ " + formatSaleAmount(sale.maxPriceManwon) : "") : null;
  return <section aria-label="최근 확인된 매매" className="my-4 rounded-2xl border border-[var(--ko-border)] bg-surface px-4 py-3 sm:px-5">
    <h3 className="text-control font-semibold text-ink">최근 확인된 매매</h3>
    {confirmedOnly && <p className="mt-2 text-sm text-muted">확인된 거래만 표시</p>}
    {sale ? <>
      <p className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <strong className="text-xl font-bold tabular-nums text-ink">{amount}</strong>
        <span data-testid="sale-cutoff" className="break-keep text-caption text-muted">{latestSaleCaption(asOf)}</span>
      </p>
      <p className="mt-1 text-control text-muted">
        <time dateTime={sale.contractDate}>{sale.contractDate}</time> 계약 · 전용 {sale.minAreaM2}
        {sale.maxAreaM2 !== sale.minAreaM2 ? " ~ " + sale.maxAreaM2 : ""}㎡
        {sale.count > 1 ? ` · 같은 날 ${sale.count}건` : sale.floor !== null ? ` · ${sale.floor}층` : ""}
      </p>
    </> : <p className={status === "loading" && showAreaComparisonLink
      ? "mt-2 min-h-[5.15rem] text-control text-muted sm:min-h-[3.75rem]"
      : "mt-2 text-control text-muted"} role="status">{status === "loading"
      ? "최근 거래를 불러오고 있어요." : status === "error"
        ? "최근 거래 요약을 불러오지 못했어요." : `${asOf}까지 확보한 신고 중 이 단지로 확인된 매매가 없어요.`}</p>}
    {historyHref && <div className="mt-1 flex flex-wrap gap-x-5">
      <a href={historyHref} className="ko-text-link inline-flex min-h-11 items-center text-control">계약일별 매매 실거래 보기</a>
      {showAreaComparisonLink && sale && <a href={`/complex/${encodeURIComponent(complexId)}/facts#area-price-peers`} data-testid="sheet-area-price-peers"
        className="ko-text-link inline-flex min-h-11 items-center text-control">면적별 비슷한 가격 단지 보기</a>}
    </div>}
  </section>;
}
