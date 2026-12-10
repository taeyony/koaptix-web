import { formatSaleAmount, type VerifiedSale } from "../lib/koaptix/salePresentation";
import { ContractPricePoints, type ContractPoint } from "./ContractPricePoints";

type Props = {
  area: string;
  sales: readonly VerifiedSale[];
  representative: boolean;
};

export function ContractPricePlot({area, sales, representative}: Props) {
  // Dates are YYYY-MM-DD. Keep the calendar distance between actual contracts.
  if (!sales.length) return null;
  const groups = new Map<string, ContractPoint>();
  for (const [day, price] of sales) {
    const key = day + "/" + price;
    const prior = groups.get(key);
    if (prior) prior.contracts++;
    else groups.set(key, {day, price, contracts: 1});
  }
  const points = [...groups.values()].sort((a, b) => b.day.localeCompare(a.day) || a.price - b.price);
  const singleDay = points[0].day === points[points.length - 1].day;
  return <figure className="my-5 rounded-xl border border-[var(--ko-border)] bg-surface p-4" aria-labelledby="contract-plot-title">
    <figcaption id="contract-plot-title" className="font-semibold">
      전용 {area}㎡ 실거래 가격 <span className="text-sm font-normal text-muted">· {sales.length.toLocaleString("ko-KR")}건</span>
    </figcaption>
    {representative && <p className="mt-1 text-sm text-muted">이 단지의 최근 계약일에 거래된 면적입니다.</p>}
    {singleDay ? <div className="mt-3 text-sm">
      <p className="text-muted"><time dateTime={points[0].day}>{points[0].day}</time> 하루에 확인된 거래</p>
      <ul className="mt-1 space-y-1 tabular-nums">
        {points.map(point => <li key={point.price}><strong>{formatSaleAmount(point.price)}</strong> · {point.contracts}건</li>)}
      </ul>
    </div> : <ContractPricePoints key={area} points={points} area={area} count={sales.length} />}
  </figure>;
}
