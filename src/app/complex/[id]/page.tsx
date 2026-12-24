import { DatedEstimate } from "../../../components/EstimateQuote";
import { ComplexShareActions } from "../../../components/ComplexShareActions";
import { nationalPointer, topDetail } from "../../../lib/koaptix/topDetail.server";
import { ResearchNote } from "../../../components/ResearchNote";
import { currentTop100 } from "../../../lib/koaptix/top100.server";
import { CloseRace, townLink } from "../../../lib/koaptix/regionalSurvey.server";
import { RankPair } from "../../../components/study/Top100";
import { calculationScope, detailRankLabel } from "../../../lib/koaptix/detailPublication";
import { weeklySaleRecord } from "../../../lib/koaptix/weeklySales.server";
import { activeReview, previousChartName } from "../../../lib/koaptix/rentalReview.server";
import { findEstimate } from "../../../lib/koaptix/estimatedPublication.server";
import { EstimateNote } from "../../../components/EstimateNote";
import { ComplexFactsSummary } from "../../../components/ComplexFactsSummary";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { buildComplexMetadata } from "../../../lib/koaptix/metadata";
import { PUBLIC_SITE_ORIGIN, getPublicPageComplexResult, publicRegionLabel } from "../../../lib/koaptix/publicPageData";
import { resolveUniverseRequest } from "../../../lib/koaptix/universes";
import { formatKrwCompact } from "../../../lib/formatters";
import FormulaExplainer from "../../../components/home/FormulaExplainer";
import { MyHomeActions } from "../../../components/home/MyHomeActions";
import { LatestVerifiedSale } from "../../../components/home/LatestVerifiedSale";
import { getLocalComplexFacts, getLocalSaleSnapshot, getPublishedFactsRank } from "../../../lib/koaptix/complexFacts.server";
import { summarizeLatestSales } from "../../../lib/koaptix/salePresentation";
import { previousFrequency, TradeFrequencyCard } from "../../../components/TradeFrequencyCard";
import { FactsValuationCard } from "../../../components/FactsValuationCard";
import { PublishedAmountComparison } from "../../../components/PublishedAmountComparison";
import { AreaPriceComparison } from "../../../components/AreaPriceComparison";
import { UnrankedReason, augustDirectoryReason } from "../../../components/UnrankedReason";
import { HouseholdCorrectionNote } from "../../../components/HouseholdCorrectionNote";
import { getComparisonStartPath, publicRankScopeLabel } from "../../../lib/koaptix/comparisonFacts";
import { getPhaseHouseholdDisplay, phaseHouseholdSource } from "../../../lib/koaptix/phaseHouseholdDisplay";
import { getWeeklyReferenceChange } from "../../../lib/koaptix/weeklyReferenceChange";
import { WeeklyReferenceChange } from "../../../components/home/WeeklyReferenceChange";
import { ScopedMonthlyReferenceChart } from "../../../components/home/ScopedMonthlyReferenceChart";
import { PeriodAreaChart } from "../../../components/home/PeriodAreaChart";
import { canRequestMonthlyReference } from "../../../lib/koaptix/monthlyReferenceEntry.server";

export const dynamic = "force-dynamic";

type RouteParams = Promise<{ id: string }>;

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: RouteParams;
  searchParams: Promise<{ universe?: string }>;
}): Promise<Metadata> {
  const resolvedParams = await params;
  const query = await searchParams;
  return buildComplexMetadata(resolvedParams.id, query.universe ?? "KOREA_ALL");
}

export default async function ComplexSharePage({
  params,
  searchParams,
}: {
  params: RouteParams;
  searchParams: Promise<{ universe?: string; peerArea?: string | string[]; peerScope?: string | string[] }>;
}) {
  const resolvedParams = await params;
  const query = await searchParams;
  if (!/^[1-9]\d*$/.test(resolvedParams.id)) notFound();
  const scope = resolveUniverseRequest(query.universe ?? null, { capability: "ranking" });
  const code = scope.requestedUniverseCode;
  const actions = <ComplexShareActions url={PUBLIC_SITE_ORIGIN + "/complex/" + resolvedParams.id} />;
  const state = await topDetail(resolvedParams.id);
  if (state?.kind === "missing") return <main className="mx-auto max-w-4xl px-4 py-10">
    {actions}<h1 className="mt-6 text-2xl font-bold">지금은 단지 정보를 확인할 수 없어요.</h1>
    <Link className="text-accent underline" href="/ranking">전국 순위 보기</Link>
  </main>;
  const held = state?.kind === "estimate" && state.quote.previous ? state.quote : null;
  const review = await activeReview(resolvedParams.id);
  const weekly = await weeklySaleRecord(resolvedParams.id);
  if (review) return <main className="mx-auto max-w-4xl px-4 py-10">
    {actions}<h1 className="mt-6 text-3xl font-bold">{review}</h1>
    <p className="my-4 text-xl font-semibold" data-testid="rental-review">임대 세대 확인 중</p>
    {weekly && <LatestVerifiedSale complexId={resolvedParams.id} asOf={weekly.asOf} confirmedOnly={weekly.confirmedOnly} sale={summarizeLatestSales(weekly.sales)} />}
    <p>확인된 매매는 볼 수 있어요. 임대 세대를 확인할 때까지 이번 시총과 순위에서 제외했어요.</p>
    <PeriodAreaChart complexId={resolvedParams.id} />
    <TradeFrequencyCard id={resolvedParams.id} />
    <Link className="mr-4 text-accent underline" href={`/ranking?universe=KOREA_ALL&complexId=${resolvedParams.id}`}>단지 상세 정보 보기 ↗</Link><Link className="text-accent underline" href={`/complex/${resolvedParams.id}/facts`}>단지 정보와 실거래 내역</Link>
  </main>;
  const [result, nationalEdition] = await Promise.all([getPublicPageComplexResult(resolvedParams.id, code),
    nationalPointer()]);
  const town = townLink(nationalEdition, resolvedParams.id);
  const top = currentTop100(nationalEdition)?.rows.find(item=>item.id===resolvedParams.id);
  const topRow = code === "KOREA_ALL" || top?.official === null ? top : undefined;
  const row = state?.kind === "official" ? state.row : result.row;
  const estimate = !row ? findEstimate(resolvedParams.id,nationalEdition) : undefined;
  const previousName = result.status === "not_found" ? previousChartName(resolvedParams.id, nationalEdition) : undefined;
  const research = !row && topRow?.kind === "조사" && topRow.official === null ? topRow : undefined;
  const currentEstimate = Boolean(estimate || research || held);
  const showSales = !currentEstimate || (weekly && !weekly.historical && weekly.sales.length > 0);
  const facts = !row && !currentEstimate && !previousName ? getLocalComplexFacts(resolvedParams.id) : null;
  const archivedLocal = currentEstimate ? null : facts ? {name:facts.name, latestSale:summarizeLatestSales(facts.sales)} : getLocalSaleSnapshot(resolvedParams.id);
  const local = weekly ? (weekly.name || archivedLocal || row ? {
    name: facts?.name ?? row?.apt_name_ko ?? weekly.name ?? archivedLocal?.name,
    latestSale: summarizeLatestSales(weekly.sales),
  } : null) : archivedLocal;
  const savedRank = facts ? getPublishedFactsRank(resolvedParams.id) : undefined;
  const canExplainAbsence = facts && !savedRank && !facts.valuation?.published && result.status === "not_found" && code === "KOREA_ALL";
  const detailHref = `/ranking?${new URLSearchParams({ universe: code, complexId: resolvedParams.id })}`;
  const households = Number(row?.household_count);
  const phase = row && getPhaseHouseholdDisplay(resolvedParams.id, row.apt_name_ko, {
    snapshotDate: row.snapshot_date, households: row.household_count == null ? null : households,
    marketCap: Number(row.market_cap_krw), universeCode: row.universe_code, publication: row,
  });
  const displayedHouseholds = phase?.current ?? households;
  const referenceWeek = row && getWeeklyReferenceChange({
    ...row, complexId: resolvedParams.id, snapshotDate: row.snapshot_date, universeCode: row.universe_code,
    marketCapKrw: Number(row.market_cap_krw), market_cap_krw: Number(row.market_cap_krw),
    household_count: row.household_count == null ? null : households,
  });
  const comparisonHref = row ? getComparisonStartPath(row) : null;
  return <main data-publication-paused={!topRow && !row && !estimate && !previousName && !local ? true : undefined}
    className="min-h-screen bg-[var(--ko-bg)] px-4 py-6 text-ink sm:px-8" data-testid="public-complex-page">
    <div className="mx-auto max-w-4xl">
      <article className="py-10" data-testid="public-complex-summary">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-2">
          <p className="text-control font-semibold text-accent">{held ? "전국 · 추정 포함 순위" : publicRegionLabel(row?.universe_code ?? code) + " · 공개 아파트 랭킹"}</p>
          {actions}
        </div>
        <h1 className="mt-3 text-3xl font-bold leading-tight sm:text-5xl">{held?.name ?? topRow?.name ?? row?.apt_name_ko ?? estimate?.name ?? previousName ?? local?.name ?? (result.status === "unavailable" ? "단지 정보를 불러오지 못했어요" : "공개 순위를 확인하지 못했어요")}</h1>
        {town && <a href={town.href} className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-accent">{town.text} ↗</a>}
        {town?.race ? <CloseRace race={town.race}/> : town && town.overlap.length > 0 && <p className="break-words text-sm leading-6 text-muted">동 순위 보류 · 선두와 조사 추정 금액의 차이가 작아요.</p>}
        {town && town.reasons.length > 0 && <p className="break-words text-sm leading-6 text-muted">
          동 순위 보류 · 금액 미확인 단지 {town.reasons.join(" · ")}
        </p>}
        {held && <DatedEstimate quote={held} />}
        {topRow && <section aria-label="전국 순위"><small>{topRow.location}</small><RankPair row={topRow}/>{topRow.official==null && !estimate && <p>{topRow.won.toLocaleString("ko-KR")}원 <span className="estimate-tag">추정</span></p>}</section>}
        {estimate && <EstimateNote row={estimate} />}
        {row ? <>
          <p className="mt-4 text-body text-muted">{[row.sigungu_name, row.legal_dong_name].filter(Boolean).join(" ")}<span className="block sm:inline"><span className="hidden sm:inline"> · </span>순위·시총 기준일 <time className="inline-block whitespace-nowrap sm:inline" dateTime={row.snapshot_date}>{row.snapshot_date}</time></span> <span className="block sm:inline"><span className="hidden sm:inline">· </span>공표일 <time className="inline-block whitespace-nowrap sm:inline" dateTime={row.published_at}>{new Intl.DateTimeFormat("sv-SE", {timeZone:"Asia/Seoul"}).format(new Date(row.published_at))}</time></span></p>
          <dl className="mt-8 grid gap-4 sm:grid-cols-3">
            {[...(row.regionalRankNote ? [{label:"지역 순위",value:row.regionalRankNote,date:row.snapshot_date}] : []), ...(code === "KOREA_ALL" && row.universe_code !== code ? [{label:"전국 순위",value:"전국 순위 확인 중",date:row.snapshot_date}] : []), { label: detailRankLabel(row), value: `${Number(row.rank_all).toLocaleString("ko-KR")}위`, date: row.snapshot_date },
              { label: calculationScope(row.household_count, row.total_household_count) || phase?.publishedScope ? "순위 기준일 추정 시가총액" : "단지 전체 추정 시가총액", value: formatKrwCompact(row.market_cap_krw),
                note: calculationScope(row.household_count, row.total_household_count) ?? (phase?.publishedScope ? `당시 시총 계산 세대수 · ${phase.publishedScope}` : undefined) },
              { label: phase ? "현재 확인한 단지 세대수" : "세대수",
                value: Number.isSafeInteger(displayedHouseholds) && displayedHouseholds > 0 ? `${displayedHouseholds.toLocaleString("ko-KR")}세대` : "확인 중",
                note: phase ? phaseHouseholdSource : undefined }].map(metric =>
                <div key={metric.label} className="rounded-2xl border border-[var(--ko-border)] bg-surface p-5"><dt className="text-control text-muted">{metric.label}</dt><dd className="mt-3 text-2xl font-bold tabular-nums">{metric.value}</dd>{metric.date ? <dd className="mt-2 text-caption text-muted"><time dateTime={metric.date}>{metric.date}</time> 기준</dd> : null}
                  {metric.note && <dd className="mt-2 text-caption text-muted">{metric.note}</dd>}</div>)}
          </dl>
          {referenceWeek && <div className="mt-4"><WeeklyReferenceChange week={referenceWeek} /></div>}
          <MyHomeActions complexId={resolvedParams.id} name={row.apt_name_ko ?? "내 아파트"} locationLabel={[row.sigungu_name, row.legal_dong_name].filter(Boolean).join(" ")} universeCode={row.universe_code} publication={row} />
          {comparisonHref ? <Link href={comparisonHref} prefetch={false} className="mt-5 inline-flex min-h-12 items-center rounded-xl border border-[var(--ko-border)] bg-[var(--ko-accent-soft)] px-5 font-semibold text-accent">이 단지와 비교하기</Link>
            : <p className="mt-5 text-caption text-muted">공개 순위·지역·기준일이 확인된 단지만 비교할 수 있어요.</p>}
          <p className="mt-6 max-w-copy text-body leading-copy text-muted">실제 거래와 면적별 세대수를 바탕으로 계산한 단지 전체의 추정 가치예요. 집 한 채의 가격이나 실제 자금 유입액을 뜻하지 않습니다.</p>
          <div className="mt-6"><FormulaExplainer /></div>
        </> : previousName ? null : currentEstimate ? (research ? <ResearchNote row={research} pointer={nationalEdition}/> : null) : <>
          {topRow && topRow.official === null ? (
            <p role="status" className="mt-5 text-body leading-copy text-muted">
              공식 순위에는 아직 들지 않았어요. 위 금액은 추정이에요.
            </p>
          ) : (
            !canExplainAbsence && <p role="status" className="mt-5 text-body leading-copy text-muted">{result.status === "unavailable" ? "지금은 순위 정보를 불러오기 어려워요. 잠시 후 다시 확인해 주세요." : scope.universeUnavailable ? "이 지역은 아직 순위가 공표되지 않았어요." : savedRank && code === "KOREA_ALL" ? "현재 조회에서는 순위를 확인하지 못했어요. 아래에서 날짜가 확인된 공표 기록을 볼 수 있어요." : "선택한 지역의 공표 목록에서 이 단지의 순위를 찾지 못했어요."}</p>
          )}
          {facts && <><ComplexFactsSummary ranking={code === "KOREA_ALL" ? savedRank : undefined} scope={publicRankScopeLabel(code)} households={facts.households} absent={Boolean(canExplainAbsence)} />
          <FactsValuationCard id={resolvedParams.id} evidence={facts.valuation} households={facts.households} ranking={savedRank} /></>}
          {canExplainAbsence && <PublishedAmountComparison id={resolvedParams.id} facts={facts} />}
        </>}
        {!previousName && !currentEstimate && !facts && code === "KOREA_ALL" && result.status === "not_found" && augustDirectoryReason(resolvedParams.id) && <p data-testid="unranked-reason" className="my-4 text-sm text-muted">2026-08-31 기준 · {augustDirectoryReason(resolvedParams.id)}</p>}
        {canExplainAbsence && <UnrankedReason id={resolvedParams.id} facts={facts} />}
        {!previousName && !currentEstimate && code === "KOREA_ALL" && result.status === "not_found" && !savedRank && !facts?.valuation?.published && <HouseholdCorrectionNote id={resolvedParams.id} />}
        {(row || facts || estimate) && <TradeFrequencyCard id={resolvedParams.id} pointer={row} archived={previousFrequency(facts?.valuation?.groups, facts?.households, savedRank?.sourceCutoff)} />}
        {(!currentEstimate || previousName) && (row || local || previousName) && <PeriodAreaChart key={"v2-"+resolvedParams.id} complexId={resolvedParams.id} eventId={row?.publication_event_id} />}
        {!previousName && !currentEstimate && (row || local) && canRequestMonthlyReference(resolvedParams.id, code, !!row) &&
          <ScopedMonthlyReferenceChart key={resolvedParams.id} complexId={resolvedParams.id} />}
        {showSales && (row || local) ? <LatestVerifiedSale complexId={resolvedParams.id} asOf={weekly?.asOf} confirmedOnly={weekly?.confirmedOnly} sale={local?.latestSale ?? null} /> : null}
        {!currentEstimate && weekly && !weekly.sales.length && archivedLocal?.latestSale && <Link className="ko-text-link" href={`/complex/${resolvedParams.id}/facts?salesEdition=archive#sales-heading`}>이전 실거래 기록 보기</Link>}
        {showSales && (row || local) && <AreaPriceComparison weekly={!!weekly && !weekly.historical} id={resolvedParams.id} name={row?.apt_name_ko ?? local?.name ?? "이 단지"}
          path={`/complex/${resolvedParams.id}`} query={query} />}
        {facts && !row ? <Link href={`/complex/${resolvedParams.id}/facts`} className="ko-text-link mt-6 inline-flex min-h-12 items-center">단지 상세·실거래 보기 ↗</Link>
          : !scope.universeUnavailable ? <Link href={detailHref} className="mt-8 inline-flex min-h-12 items-center rounded-xl bg-[var(--ko-accent-soft)] px-5 font-semibold text-accent">{row ? "시총 변화 차트·상세 정보 보기 ↗" : "랭킹에서 단지 상태 확인 ↗"}</Link> : null}
        <nav className="mt-8 flex flex-wrap gap-5 text-control text-accent" aria-label="단지 페이지 탐색">{facts && !row && !scope.universeUnavailable && <Link href={detailHref}>단지 상세 정보 보기 ↗</Link>}{!currentEstimate && !row && !local ? <Link className="ko-text-link" prefetch={false} href={`/complex/${resolvedParams.id}/facts`}>매매 실거래 내역</Link> : null}<Link className="ko-text-link" href="/play">다른 아파트 찾기</Link>{!scope.universeUnavailable ? <Link className="ko-text-link" href={`/ranking?${new URLSearchParams({ universe: code, view: "published" })}`}>{publicRegionLabel(code)} 공표 순위 보기</Link> : null}</nav>
        <p className="mt-10 text-caption leading-copy text-muted">공개 테스트 중 · 추정 시가총액과 순위는 참고 정보이며, 공식 가격지수나 투자 추천이 아닙니다.</p>
      </article>
    </div>
  </main>;
}
