import { getAreaPriceComparison } from "../lib/koaptix/areaPricePeers.server";
import { AreaPriceFilters } from "./AreaPriceFilters";

type Props = {
  id: string;
  name: string;
  path: string;
  query: Record<string, string | string[] | undefined>;
  weekly?: boolean;
  salesArea?: string;
};

export function AreaPriceComparison({ id, name, path, query, salesArea, weekly = false }: Props) {
  const requested = typeof query.peerArea === "string" && /^\d{1,4}$/.test(query.peerArea)
    ? Number(query.peerArea) : undefined;
  const wantedBand = requested ?? (salesArea ? Math.floor(Number(salesArea)) : undefined);
  const data = getAreaPriceComparison(id, wantedBand, weekly);
  const kept = new URLSearchParams();
  for (const key of ["area", "universe", "page", "homeVisit", "salesEdition"]) {
    const value = query[key];
    if (typeof value === "string" && value) kept.set(key, value);
  }
  return <section id="area-price-peers" aria-labelledby="area-price-heading" data-testid="area-price-peers"
    className="my-5 scroll-mt-5 rounded-2xl border border-[var(--ko-border)] bg-surface p-4 sm:p-5">
    <h2 id="area-price-heading" className="text-lg font-bold">같은 면적대의 집은 얼마에 팔렸나요?</h2>
    {data && wantedBand !== undefined && data.selected.band !== wantedBand &&
      <p className="mt-2 text-sm text-muted">전용 {wantedBand}㎡형은 비교할 가격이 아직 없어 거래가 가장 많았던 전용 {data.selected.band}㎡형을 보여드려요.</p>}
    {data
      ? <AreaPriceFilters key={id + "-" + data.selected.band} data={data} name={name} path={path}
          keptQuery={kept.toString()} initialScope={query.peerScope === "other" ? "other" : "regional"} />
      : <p className="mt-2 text-sm text-muted">같은 전용면적대의 실거래가를 비교할 자료가 아직 부족해요.</p>}
  </section>;
}
