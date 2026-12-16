import edition from "../lib/koaptix/data/facts-national-publication.json";
import directory from "../lib/koaptix/data/august-directory-reasons.json";
import august from "../lib/koaptix/data/august-rank-exclusions.json";
import { formatKrwCompact } from "../lib/formatters";
import { factsPublicationCoverage, regionalAmountBelowNationalCutoff, type ComplexFacts } from "../lib/koaptix/complexFacts.server";
import { PREVIOUS_VALUATION_AS_OF } from "../lib/koaptix/salePresentation";

const JINWOL_SAEHAN_ID = "168776";

const missingRoster = new Set(directory.missing);

export function augustDirectoryReason(id: string) {
  if (directory.event !== edition.publicationEventId || directory.snapshotDate !== edition.snapshotDate ||
      directory.generation !== edition.generationId) return null;
  const rank = (directory.rank as Record<string, number>)[id];
  if (rank) return `이날 전국 적격 순위는 ${rank.toLocaleString("ko-KR")}위로, 화면에 표시하는 상위 1,000곳 범위 밖이었어요.`;
  if (missingRoster.has(Number(id))) return "이날 계산에 사용한 단지 원장에는 면적별 세대수 입력이 없어 시가총액을 산정할 수 없었어요.";
  return null;
}

export function UnrankedReason({ id, facts }: { id: string; facts: ComplexFacts }) {
  const {snapshotDate, sourceCutoff, count} = factsPublicationCoverage;
  const evidence = facts.valuation;
  const amounts = regionalAmountBelowNationalCutoff(id);
  const groups = evidence?.groups;
  const homes = groups?.reduce((n, [, h]) => n+h, 0) ?? 0;
  const covered = groups?.reduce((n, [, h, trades]) => n+(trades>=3 ? h : 0), 0) ?? 0;
  let reason: string;
  const prior = (august.reasons as Record<string,string>)[id];
  const historical = augustDirectoryReason(id);
  if (historical) {
    reason = historical;
  } else if (snapshotDate === august.snapshotDate && prior) {
    reason = "당시 계산 기록의 제외 사유 · " + prior;
  } else if (amounts) {
    reason = `같은 날 이 단지의 지역 공표 시총은 ${formatKrwCompact(amounts.amount)}, 전국 ${count.toLocaleString("ko-KR")}위의 시총은 ${formatKrwCompact(amounts.cutoff)}이었어요.`;
  } else if (facts.registeredOn && facts.registeredOn > snapshotDate) {
    reason = `이 단지는 공표 기준일이 지난 ${facts.registeredOn}에 서비스에 등록됐어요.`;
  } else if (evidence?.reference && evidence.reference[0] > snapshotDate) {
    reason = `아래 참고 시총은 그 뒤인 ${evidence.reference[0]}에 계산한 금액이에요.`;
  } else if (evidence?.priceReview === "trade_order_pending") {
    reason = `${sourceCutoff} 자료에 같은 날 금액이 다른 거래가 있어, 어느 거래를 계산에 쓸지 더 확인해야 해요.`;
  } else if (groups && homes === facts.households && homes > 0 && 100*covered < 95*homes) {
    const subtotal = evidence?.partial;
    if (subtotal) {
      const counted = subtotal.pricedHouseholds + (subtotal.modeled?.households ?? 0);
      if (id === JINWOL_SAEHAN_ID && subtotal.pricedHouseholds === covered) {
        return (
          <section aria-labelledby="unranked-reason-heading" data-testid="unranked-reason" className="my-4 border-l-2 border-[var(--ko-accent)] pl-3">
            <h2 id="unranked-reason-heading" className="font-semibold">전국 순위와 최근 시총 계산 범위</h2>
            <dl className="mt-1 space-y-2 text-sm leading-relaxed">
              <div>
                <dt className="font-semibold">전국 순위 · <time dateTime={snapshotDate}>{snapshotDate}</time></dt>
                <dd>이날 전국 순위표에는 {facts.name}이 없어요. 당시 미등재 사유는 이 화면에서 확인할 수 없어요.</dd>
              </div>
              <div>
                <dt className="font-semibold">참고 시총 · <time dateTime={PREVIOUS_VALUATION_AS_OF}>{PREVIOUS_VALUATION_AS_OF}</time></dt>
                <dd>전체 {homes.toLocaleString("ko-KR")}세대 중 {counted.toLocaleString("ko-KR")}세대의 금액을 합산했어요.{subtotal.modeled && " 추정 금액도 포함돼요."}</dd>
              </div>
            </dl>
          </section>
        );
      }
      reason = `거래가 드문 면적이 있어, ${homes.toLocaleString("ko-KR")}세대 중 금액을 계산한 ${counted.toLocaleString("ko-KR")}세대까지만 보여드려요.`;
    } else {
      reason = "거래가 드문 면적이 있어, 아직 단지 전체 금액을 계산하기 어려워요.";
    }
  } else if (evidence?.needs === "site") {
    reason = "현재는 같은 주소의 매매가 이 단지의 거래인지 더 확인해야 시총을 계산할 수 있어요.";
  } else if (evidence?.needs === "roster" || facts.households === null) {
    reason = "현재는 면적별로 몇 세대가 있는지 더 확인해야 단지 전체 금액을 계산할 수 있어요.";
  } else if (evidence?.needs === "reconciliation") {
    reason = "현재는 거래된 면적과 같은 크기의 집이 몇 세대인지 맞춰 보는 중이에요.";
  } else {
    reason = "당시 이 단지가 빠진 자세한 이유는 기록에서 확인되지 않아요.";
  }
  return <section aria-labelledby="unranked-reason-heading" data-testid="unranked-reason" className="my-4 border-l-2 border-[var(--ko-accent)] pl-3">
    <h2 id="unranked-reason-heading" className="font-semibold">왜 전국 순위가 없나요?</h2>
    <p className="mt-1 text-sm leading-relaxed"><time dateTime={snapshotDate}>{snapshotDate}</time> 기준 전국 순위표에는 이 단지가 없어요. {reason}</p>
  </section>;
}
