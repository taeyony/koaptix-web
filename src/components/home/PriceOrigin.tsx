import type { MapPeak, PriceProvenance } from "../../lib/koaptix/priceProvenance";
import { formatMarketCapKrw } from "../../lib/formatters";

export function PriceOrigin({ row }: { row: PriceProvenance }) {
  if (row.valuationSource !== "OFFICIAL" && row.valuationSource !== "LIMITED_H4") return null;
  return <span className="block whitespace-normal break-keep text-caption font-normal text-muted" data-price-origin={row.valuationSource}>
    {row.valuationSource === "LIMITED_H4" ? "가격 출처 · 임대 세대 배분 추정"
      : "가격 출처 · 공식 장부"}
    {row.priceLabels?.map(label => <span className="block" key={label}>{label}</span>)}
  </span>;
}

export function MapPeakPrice({ peak }: { peak?: MapPeak | null }) {
  if (!peak?.valuationSource) return null;
  return <span className="block text-caption" data-peak-complex={peak.id}>
    최고 시총 단지 · {peak.name} · {formatMarketCapKrw(peak.amount)}
    <PriceOrigin row={peak} />
  </span>;
}

