import { detailRankLabel } from "../../../../lib/koaptix/detailPublication";
import { formatKrwCompact } from "../../../../lib/formatters";
import { previousFrequency, TradeFrequencyCard } from "../../../../components/TradeFrequencyCard";
import { ComplexFactsSummary } from "../../../../components/ComplexFactsSummary";
import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { getComplexFacts, getFactsRankForPublication } from "../../../../lib/koaptix/complexFacts.server";
import { getPublicPageComplexResult } from "../../../../lib/koaptix/publicPageData";
import { validHomeSearchVisitToken } from "../../../../lib/koaptix/homeSearchVisit";
import { FACTS_SALES_PAGE_SIZE, formatSaleAmount, summarizeLatestSales, VERIFIED_SALES_AS_OF, type VerifiedSale } from "../../../../lib/koaptix/salePresentation";
import { LatestVerifiedSale } from "../../../../components/home/LatestVerifiedSale";
import { ContractPricePlot } from "../../../../components/ContractPricePlot";
import { FactsValuationCard } from "../../../../components/FactsValuationCard";
import { PublishedAmountComparison } from "../../../../components/PublishedAmountComparison";
import { AreaPriceComparison } from "../../../../components/AreaPriceComparison";
import { FactsSalePages, FactsSaleScopeField } from "../../../../components/FactsSaleFilters";
import { UnrankedReason } from "../../../../components/UnrankedReason";
import { HouseholdCorrectionNote } from "../../../../components/HouseholdCorrectionNote";
import { FactsSearchReturn } from "../../../../components/home/FactsSearchReturn";
import { ScopedMonthlyReferenceChart } from "../../../../components/home/ScopedMonthlyReferenceChart";
import { PeriodAreaChart } from "../../../../components/home/PeriodAreaChart";
import { canRequestMonthlyReference } from "../../../../lib/koaptix/monthlyReferenceEntry.server";

export const dynamic = "force-dynamic";
const numbers = new Intl.NumberFormat("ko-KR");
const readFacts = cache(getComplexFacts);
type Props = {
  params: Promise<{id: string}>;
  searchParams: Promise<{page?: string; area?: string | string[]; homeVisit?: string | string[]; peerArea?: string | string[]; peerScope?: string | string[]}>;
};

export async function generateMetadata({params}: Props): Promise<Metadata> {
  const {id} = await params;
  const [facts, result] = await Promise.all([readFacts(id),getPublicPageComplexResult(id,"KOREA_ALL")]);
  if (!facts && !result.row) notFound();
  const title = `${result.row?.apt_name_ko ?? facts?.name} 매매 실거래 · ${result.row?.sigungu_name ?? facts?.location} | KOAPTIX`;
  const description = `${result.row ? `${detailRankLabel(result.row)} ${result.row.rank_all}위 · ${formatKrwCompact(result.row.market_cap_krw)} · ${result.row.snapshot_date}` : facts?.location} · 공개 신고자료에서 확인한 매매 ${numbers.format(facts?.sales.length ?? 0)}건의 계약일, 전용면적, 층, 거래금액을 확인하세요.`;
  const url = `/complex/${id}/facts`;
  return {title, description, alternates: {canonical: url}, openGraph: {title, description, url, siteName: "KOAPTIX", locale: "ko_KR", type: "website"}};
}

export default async function ComplexFactsPage({params, searchParams}: Props) {
  const {id} = await params;
  const [facts, publicResult] = await Promise.all([readFacts(id), getPublicPageComplexResult(id, "KOREA_ALL")]);
  const published = publicResult.row;
  if (!facts && published) return <main className="mx-auto max-w-3xl p-6"><h1>{published.apt_name_ko}</h1><p>{published.universe_code !== "KOREA_ALL" && "전국 순위 확인 중 · "}{detailRankLabel(published)} {Number(published.rank_all).toLocaleString("ko-KR")}위 {published.regionalRankNote} · {formatKrwCompact(published.market_cap_krw)} · {Number(published.household_count).toLocaleString("ko-KR")}세대 · {published.snapshot_date}</p><Link href={`/complex/${id}`}>단지 상세 정보 보기</Link></main>;
  if (!facts) { if (publicResult.status === "unavailable") return <main>지금은 공표 정보를 불러오기 어려워요.</main>; notFound(); }
  const {name, location, sales, archived} = facts;
  const households = published?.household_count == null ? facts.households : Number(published.household_count);
  const register = facts.valuation?.apartmentRegister;
  const ranking = published && published.universe_code !== "KOREA_ALL" ? undefined : getFactsRankForPublication(id, publicResult);
  const query = await searchParams;
  const {page: requested, area: requestedArea, homeVisit: requestedVisit} = query;
  const homeVisit = typeof requestedVisit === "string" && validHomeSearchVisitToken(requestedVisit) ? requestedVisit : undefined;
  const byArea = new Map<string, VerifiedSale[]>();
  for (const sale of sales) {
    const key = String(Number(sale[2]));
    const group = byArea.get(key);
    if (group) group.push(sale);
    else byArea.set(key, [sale]);
  }
  const areas = [...byArea.keys()].sort((a,b) => Number(a)-Number(b));
  const area = typeof requestedArea === "string" && byArea.has(requestedArea) ? requestedArea : "";
  const filtered = byArea.get(area) ?? sales;
  const latest = summarizeLatestSales(filtered);
  const latestAreas = new Set(filtered.filter(sale => sale[0] === latest?.contractDate).map(sale => String(Number(sale[2]))));
  // For same-day contracts in different sizes, prefer the longer history.
  const chartArea = area || areas.filter(key => latestAreas.has(key)).reduce((best, key) =>
    (byArea.get(key)?.length ?? 0) > (byArea.get(best)?.length ?? 0) ? key : best, "");
  const last = Math.max(1, Math.ceil(filtered.length / FACTS_SALES_PAGE_SIZE));
  const page = typeof requested === "string" && /^\d{1,6}$/.test(requested) ? Math.min(last,Math.max(1,Number(requested))) : 1;
  const visible = filtered.slice((page-1)*FACTS_SALES_PAGE_SIZE, page*FACTS_SALES_PAGE_SIZE);
  return <main className="min-h-screen bg-[var(--ko-bg)] px-4 py-6 text-ink sm:px-8">
    <div className="mx-auto max-w-3xl">
      <article className="py-8">
        <p className="text-sm font-semibold text-accent">단지 상세</p>
        <h1 className="mt-2 text-3xl font-bold">{name}</h1>
        <p className="mt-2 text-muted" data-testid="facts-location">{location}</p>
        {published && <p>{published.universe_code !== "KOREA_ALL" && "전국 순위 확인 중 · "}{detailRankLabel(published)} {Number(published.rank_all).toLocaleString("ko-KR")}위 {published.regionalRankNote} · {formatKrwCompact(published.market_cap_krw)} · {published.snapshot_date}</p>}
        {publicResult.status === "unavailable" && <p role="status">공표 정보를 불러오지 못했어요. 잠시 후 다시 확인해 주세요.</p>}
        {!published && <ComplexFactsSummary ranking={ranking} households={households} absent={publicResult.status === "not_found" && !facts.valuation?.published} />}
        {ranking && publicResult.status !== "ready" && <p className="mt-2 text-sm text-muted">
          {publicResult.status === "not_found" ? "현재 전국 상위 1,000위에서 찾을 수 없어요." : "현재 전국 순위를 불러오지 못했어요."} 아래 순위는 {ranking.snapshotDate}의 공표 기록이에요.
        </p>}
        {publicResult.status === "not_found" && !ranking && !facts.valuation?.published && <UnrankedReason id={id} facts={facts} />}
        {publicResult.status === "not_found" && !ranking && !facts.valuation?.published && <HouseholdCorrectionNote id={id} />}
        <PeriodAreaChart key={"v2-"+id} complexId={id} />
        {canRequestMonthlyReference(id) && <ScopedMonthlyReferenceChart key={id} complexId={id} />}
        <LatestVerifiedSale complexId={id} sale={latest} historyHref={sales.length ? "#sales-heading" : null} />
        <AreaPriceComparison id={id} name={name} path={`/complex/${id}/facts`} query={query} salesArea={area} />
        <TradeFrequencyCard id={id} pointer={publicResult.row} archived={previousFrequency(facts.valuation?.groups, households, ranking?.sourceCutoff)} />
        {(!published || ranking) && <FactsValuationCard id={id} households={households} evidence={facts.valuation} ranking={ranking} />}
        {!published && !ranking && !facts.valuation?.published && <PublishedAmountComparison id={id} facts={facts} />}
        <dl className="my-7 rounded-2xl border border-[var(--ko-border)] bg-surface p-5">
          <dt className="text-sm text-muted">{register ? "아파트 세대수" : facts.householdBasis ? "현재 확인한 단지 세대수" : "세대수"}</dt>
          <dd className="mt-1 text-2xl font-bold" data-testid="facts-households">{households === null ? "확인 중" : numbers.format(households) + "세대"}</dd>
          {register ? (
            <dd className="mt-1 text-caption text-muted">{register.edition} 건축물대장 기준 · 별도 {numbers.format(register.otherUnits)}호는 아파트 시총에서 제외했습니다.</dd>
          ) : facts.householdBasis ? (
            <dd className="mt-1 text-caption text-muted">
              국토교통부 호별 자료 {facts.householdBasis.sourceDate} 기준 · {facts.householdBasis.verifiedOn} 단지별 대조
            </dd>
          ) : households !== null && <dd className="mt-1 text-caption text-muted">{facts.registeredOn ? `서비스 등록일 ${facts.registeredOn}` : facts.profileAsOf ? `${facts.profileAsOf} 확인 · 단지 기본정보` : archived ? "2026-10-15 확인 · 단지 기본정보" : "단지 기본정보 기준"}</dd>}
        </dl>
        <section aria-labelledby="sales-heading">
          <h2 id="sales-heading" className="text-xl font-bold">매매 실거래 내역</h2>
          {facts.valuation ? <>
            <p className="mt-2 text-sm text-muted">{VERIFIED_SALES_AS_OF}까지 확보한 국토교통부 신고에서 이 단지로 확인한 매매는 전체 면적 {numbers.format(sales.length)}건입니다. 해제 거래는 제외했습니다.</p>
            {facts.valuation.pending > 0 && <p className="mt-1 text-sm text-muted">같은 주소에서 찾은 과거 신고 {numbers.format(facts.valuation.pending)}건은 단지 귀속·신고 이력을 확인 중입니다.</p>}
          </> : <p className="mt-2 text-sm text-muted">2025년 9월부터 확인한 국토교통부 매매 신고자료입니다. 2026년 9~11월은 {VERIFIED_SALES_AS_OF}에 확보한 신고분까지 반영했습니다. 확인된 해제 거래는 제외했습니다.</p>}
          {sales.length > 0 ? <>
            {areas.length > 1 && <form action={`/complex/${id}/facts#sales-heading`} method="get" className="mt-5 flex flex-wrap items-end gap-2">
              {homeVisit && <input type="hidden" name="homeVisit" value={homeVisit} />}
              <FactsSaleScopeField />
              <label className="grid gap-1 text-sm font-semibold">전용면적
                <select name="area" defaultValue={area} className="min-h-11 rounded-lg border border-[var(--ko-border)] bg-surface px-3 text-base text-ink">
                  <option value="">전체 면적</option>
                  {areas.map(key => <option value={key} key={key}>{key}㎡ ({byArea.get(key)?.length}건)</option>)}
                </select>
              </label>
              <button type="submit" className="min-h-11 rounded-lg bg-[var(--ko-accent-soft)] px-4 font-semibold text-accent">조회</button>
            </form>}
            {requestedArea && !area && <p className="mt-2 text-sm text-muted">요청한 면적의 계약을 확인할 수 없어 전체 거래를 표시합니다.</p>}
            {chartArea && <ContractPricePlot area={chartArea} sales={byArea.get(chartArea)!} representative={!area && areas.length > 1} />}
            <p id="sales-list" className="my-4 font-semibold">{area && `전용 ${area}㎡ · `}확인된 거래 {numbers.format(filtered.length)}건</p>
            <table className="w-full border-collapse text-left text-sm tabular-nums" aria-label="계약일별 매매 실거래">
              <thead className="border-y border-[var(--ko-border)] text-muted"><tr>{["계약일","전용면적","층","거래금액"].map((label,i)=><th key={label} scope="col" className={i===3?"py-3 text-right":"py-3"}>{label}</th>)}</tr></thead>
              <tbody>{visible.map(([day,amount,area,floor],i)=><tr key={i} className="border-b border-[var(--ko-border)]">
                <td className="py-3"><time dateTime={day}>{day}</time></td>
                <td>{area}㎡</td><td>{floor===null?"미확인":floor+"층"}</td><td className="text-right font-semibold">{formatSaleAmount(amount)}</td>
              </tr>)}</tbody>
            </table>
            {last > 1 && <FactsSalePages id={id} page={page} last={last} area={area} homeVisit={homeVisit} />}
          </> : <p className="my-5 rounded-xl border border-[var(--ko-border)] p-4">이 기간의 보존 자료에서 이 단지로 확인된 거래가 없습니다.</p>}
        </section>
        <FactsSearchReturn complexId={id} visitToken={homeVisit} />
      </article>
    </div>
  </main>;
}
