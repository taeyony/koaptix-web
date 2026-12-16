import type { ComplexFacts } from "../lib/koaptix/complexFacts.server";
import { getPublishedAmountPeers, getRegionalPublishedPeer } from "../lib/koaptix/publishedAmountPeers.server";
import { PREVIOUS_VALUATION_AS_OF } from "../lib/koaptix/salePresentation";
import { valuationSubtotalKrw } from "../lib/koaptix/regionComplexDirectory";
import { formatKrw, formatKrwCompact } from "../lib/formatters";
import { PublishedAmountPeerList } from "./PublishedAmountPeerList";

const JINWOL_SAEHAN_ID = "168776";

function comparisonAmount(id: string, facts: ComplexFacts) {
  const valuation = facts.valuation;
  if (valuation?.reference) {
    const [date, value] = valuation.reference;
    return { date, value, label: "참고 시총" };
  }
  const partial = valuation?.partial;
  if (partial && facts.households) {
    const homes = partial.pricedHouseholds + (partial.modeled?.households ?? 0);
    const value = valuationSubtotalKrw(partial);
    if (homes > 0 && homes <= facts.households) {
      const householdScope = `${facts.households.toLocaleString("ko-KR")}세대 중 ${homes.toLocaleString("ko-KR")}세대`;
      return { date: PREVIOUS_VALUATION_AS_OF, value, label: `${householdScope} 소계`, householdScope };
    }
  }
  const published = getRegionalPublishedPeer(id);
  if (published) return { date: published.asOf, value: published.amountKrw, label: `${published.regionLabel} 공표 시총` };
}

export function PublishedAmountComparison({ id, facts }: { id: string; facts: ComplexFacts }) {
  const target = comparisonAmount(id, facts);
  if (!target) return null;
  const peers = getPublishedAmountPeers(id, facts.location, target.value);
  if (!peers) return null;
  const saehanSubtotalScope = id === JINWOL_SAEHAN_ID ? target.householdScope : undefined;
  const amount = <strong><data value={target.value} title={formatKrw(target.value)}>{formatKrwCompact(target.value)}</data></strong>;
  return <section aria-labelledby="amount-comparison-heading" data-testid="amount-comparison"
    className="my-5 rounded-2xl border border-[var(--ko-border)] bg-surface p-5">
    <h2 id="amount-comparison-heading" className="text-lg font-bold">단지 시가총액 비교</h2>
    <p className="mt-2 text-sm leading-relaxed">
      {facts.name}의 <time dateTime={target.date}>{target.date}</time>{" "}
      {saehanSubtotalScope ? <>
        참고 소계({saehanSubtotalScope}, 약 {amount})와 공표 시총이 가까운 단지를 보여드려요.{" "}
        아래 순위는 각 비교 단지가 표시된 날짜에 자기 지역에서 기록한 순위예요.{" "}
        이 소계만으로 {facts.name}의 순위는 알 수 없어요.
      </> : <>{target.label} {amount}과 각 지역 순위표의 시총을 비교해요.</>}
    </p>
    <PublishedAmountPeerList key={id} regionLabel={peers.regionLabel} regional={peers.regional} other={peers.other} target={target.value} />
  </section>;
}
