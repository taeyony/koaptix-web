import Link from "next/link";
import { WeeklyReferenceChange } from "./home/WeeklyReferenceChange";
import { PartialValuationSummary } from "./RegionalSubtotal";
import { formatKrw, formatKrwCompact } from "../lib/formatters";
import { factsPublicationCoverage, type FactsValuation, type getPublishedFactsRank } from "../lib/koaptix/complexFacts.server";
import { VERIFIED_SALES_AS_OF } from "../lib/koaptix/salePresentation";

const number = new Intl.NumberFormat("ko-KR");
const percent = new Intl.NumberFormat("ko-KR", {maximumFractionDigits: 1});

export function FactsValuationCard({id, evidence, households, ranking}: {
  id: string; evidence?: FactsValuation; households: number | null; ranking?: ReturnType<typeof getPublishedFactsRank>;
}) {
  if (!ranking && !evidence) {
    const {sourceCutoff} = factsPublicationCoverage;
    return <section aria-labelledby="facts-cap-heading" className="my-5 rounded-2xl border border-[var(--ko-border)] bg-surface p-5">
      <h2 id="facts-cap-heading" className="text-lg font-bold">단지 참고 시가총액</h2>
      <p className="mt-2 text-sm text-muted"><time dateTime={sourceCutoff}>{sourceCutoff}</time> 기준으로는 확인된 단지 전체 금액이 아직 없어요.</p>
    </section>;
  }
  const {published, groups} = evidence ?? {};
  const factsReference = evidence?.reference;
  const chartReference = ranking?.reference;
  const reference = factsReference && (!chartReference || factsReference[0] > chartReference.date)
    ? {date: factsReference[0], value: factsReference[1], midMonth: true, scope: undefined}
    : chartReference;
  const asOf = ranking?.sourceCutoff ?? VERIFIED_SALES_AS_OF;
  const total = groups?.reduce((sum, [, homes]) => sum + homes, 0) ?? 0;
  const consistent = !!groups && total > 0 && total === households;
  const covered = groups?.reduce((sum, [, homes, count]) => sum + (count >= 3 ? homes : 0), 0) ?? 0;
  const required = Math.ceil(total * 95 / 100);
  return <section aria-labelledby="facts-cap-heading" className="my-5 rounded-2xl border border-[var(--ko-border)] bg-surface p-5">
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
      <h2 id="facts-cap-heading" className="text-lg font-bold">이전 산식 기록 · 단지 참고 시가총액</h2>
      <span className="text-caption text-muted"><time dateTime={asOf}>{asOf}</time> 기준</span>
    </div>
    {reference ? <>
      <p className="mt-2 text-xl font-bold text-accent">{formatKrwCompact(reference.value)}</p>
      <p className="mt-1 text-sm text-muted"><time dateTime={reference.date}>{reference.date}</time> {reference.midMonth ? "월중" : "월말"} 계산 · {formatKrw(reference.value)}</p>
      {reference.scope && <p className="mt-1 text-sm text-muted">계산 범위 · {reference.scope}</p>}
      {reference.date < asOf && <p className="mt-2 text-sm">{asOf} 참고 시총은 확인 중입니다.</p>}
      {evidence?.priceReview === "last3_avg_12m" && consistent && <p className="mt-2 text-sm text-muted">
        가격을 확인한 세대 {number.format(covered)} / {number.format(total)}세대 ({percent.format(100 * covered / total)}%) · 면적군별 최근 유효 계약 3건 평균
      </p>}
    </> : consistent ? <>
      {evidence?.partial && evidence.partial.pricedHouseholds === covered && covered < required ?
        <div className="mt-2"><PartialValuationSummary partial={evidence.partial} total={total} /></div> :
        <p className="mt-2 font-semibold">{covered >= required && evidence?.priceReview !== "trade_order_pending" ? "필요한 거래 건수가 모였어요. 전체 금액은 아직 확인 중이에요." : "단지 전체 금액은 아직 확인 중이에요."}</p>}
      {evidence?.priceReview === "trade_order_pending" && <p className="mt-2 text-sm">같은 날 서로 다른 금액의 계약이 있어, 최근 3건에 어느 계약이 포함되는지 확인 중입니다.</p>}
      {!evidence?.partial && <p className="mt-2 text-sm">최근 12개월에 매매가 3건 이상 확인된 면적군은 <strong>{number.format(covered)} / {number.format(total)}세대 ({percent.format(100 * covered / total)}%)</strong>예요.</p>}
      {evidence?.partial?.modeled && <p className="mt-2 text-sm text-muted">{evidence.partial.modeled.area}는 이 면적의 거래와 같은 단지 {evidence.partial.modeled.anchor}의 과거 가격 관계를 함께 살펴 추정했어요.</p>}
      <p className="mt-1 text-sm text-muted">공식 산식은 최소 {number.format(required)}세대(95%)의 면적별 대표가격을 실거래로 확인해요.</p>
    </> : !evidence ? <p className="mt-2 text-sm">{asOf} 참고 시총은 확인 중입니다.</p> : <p className="mt-2 text-sm">{evidence.needs === "site"
      ? "단지 주소와 과거 신고의 연결을 확인 중입니다. 시총은 확인이 끝난 뒤 표시합니다."
      : evidence.needs === "roster"
        ? "면적별 세대수를 확인 중입니다. 면적별 대표가격에 적용할 세대수가 확인되면 시총을 계산할 수 있습니다."
        : "거래된 면적과 단지의 세대수 구성을 대조 중입니다. 확인이 끝나면 시총을 계산할 수 있습니다."}</p>}
    {consistent && <details className="mt-3 text-sm">
      <summary className="w-fit cursor-pointer py-2 font-semibold text-accent">면적별 세대수와 거래 건수</summary>
      {evidence?.partial && <p className="my-2 text-muted">실거래 기반 소계 {formatKrw(evidence.partial.amountKrw)}{evidence.partial.modeled && <> · 추정분 {formatKrw(evidence.partial.modeled.amountKrw)} · 합계 {formatKrw(evidence.partial.amountKrw + evidence.partial.modeled.amountKrw)}</>}</p>}
      <table className="mt-1 w-full border-collapse text-left tabular-nums" aria-label="최근 12개월 면적군별 거래 근거">
        <thead className="border-y border-[var(--ko-border)] text-muted"><tr><th scope="col" className="py-2">전용면적군</th><th scope="col" className="text-right">세대수</th><th scope="col" className="text-right">확인 매매</th></tr></thead>
        <tbody>{groups.map(([label, homes, count]) => <tr key={label} className="border-b border-[var(--ko-border)]">
          <th scope="row" className="py-2 font-normal">{label}</th><td className="text-right">{number.format(homes)}세대</td><td className="text-right">{number.format(count)}건</td>
        </tr>)}</tbody>
      </table>
    </details>}
    {ranking ? <div className="mt-4 border-t border-[var(--ko-border)] pt-3">
      <h3 className="text-sm font-semibold">전국 순위 공표 기록</h3>
      <p className="mt-1 font-bold">전국 {number.format(ranking.rank)}위 · {formatKrwCompact(ranking.publishedKrw)}</p>
      <p className="mt-1 text-sm text-muted">순위 기준일 <time dateTime={ranking.snapshotDate}>{ranking.snapshotDate}</time> · 공표일 <time dateTime={ranking.publishedOn}>{ranking.publishedOn}</time></p>
      {ranking.publishedScope && <p className="mt-1 text-sm text-muted">당시 시총 계산 세대수 · {ranking.publishedScope}</p>}
      {ranking.referenceWeek && <div className="mt-2"><WeeklyReferenceChange week={ranking.referenceWeek} /></div>}
      <Link prefetch={false} href={`/ranking?universe=KOREA_ALL&complexId=${id}`} className="ko-text-link mt-1 inline-flex min-h-11 items-center">전국 순위·시총 차트 보기</Link>
    </div> : published && <p className="mt-3 text-sm text-muted">전국 순위 공표 시총 · {published[0]} 기준 {formatKrwCompact(published[1])} <Link prefetch={false} href={`/ranking?universe=KOREA_ALL&complexId=${id}`} className="ko-text-link">순위 상세</Link></p>}
  </section>;
}

