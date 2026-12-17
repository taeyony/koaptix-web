"use client";

import { regionChoices } from "../../../lib/koaptix/regionChoices";
import { INTEGRATED_DIRECTORY_SCOPE } from "../../../lib/koaptix/regionComplexDirectory";
import { useRouter } from "next/navigation";
import { getHomeUniverseRegistry, getUniverseLabel } from "../../../lib/koaptix/universes";
import { HomeV2SectionHeading } from "./HomeV2SectionHeading";
import type { PublishedMapSummary } from "../../../lib/koaptix/mapPresentation";

export function HomeV2IndexPanel({ universeCode, summary, summaryStatus = "loading" }: { universeCode: string; summary?: PublishedMapSummary | null; summaryStatus?: "loading" | "ready" | "error" | "unavailable" }) {
  const router = useRouter();
  const options = regionChoices(getHomeUniverseRegistry().filter(item => item.scope === "MACRO"), universeCode);

  return (
    <section id="index" tabIndex={-1} data-testid="public-service-index" className="order-3 min-w-0 border-b border-[var(--ko-border)] py-8 lg:order-3 lg:border-b-0 lg:border-l lg:px-8">
      <HomeV2SectionHeading title="지도 표본과 지수 계산법" note={getUniverseLabel(universeCode)} />
      <label className="mt-4 flex items-center gap-3 text-caption font-semibold text-muted">
        표시 지역
        <select aria-label="지도 표시 지역" value={universeCode}
          onChange={event => router.push(event.target.value === INTEGRATED_DIRECTORY_SCOPE ? '/regions/jeonnam-gwangju' : '/?universe=' + encodeURIComponent(event.target.value) + '#index')}
          className="ko-index-select min-w-0 flex-1 rounded-lg border border-[var(--ko-border)] px-3 py-3 text-control font-semibold focus-visible:outline-2 focus-visible:outline-accent">
          {!options.some(item => item.code === universeCode) ? <option value={universeCode}>{getUniverseLabel(universeCode)}</option> : null}
          {options.map(item => <option key={item.code} value={item.code}>{item.label}</option>)}
        </select>
      </label>

      <div className="mt-5 rounded-xl border border-[var(--ko-border)] p-4">
        <h3 className="font-semibold">전국 KOAPTIX 시범 지수</h3>
        <p className="ko-copy mt-2 text-caption text-muted">2024년 1월 2일을 1,000으로 두고, 이웃한 두 화요일에 세대 구성과 가격을 확인한 면적군이 모두 같은 단지만 비교해요. 시가총액 합계의 변화율을 매주 이어 붙이고 한 단지의 비중은 10%로 제한해요.</p>
        <p className="ko-copy mt-3 text-caption text-muted">현재 전국 공식 단지의 과거 가치를 검증된 세대 구성으로 추정했어요. 조사 추정과 별도 추정은 제외해요. 최근 30일은 거래 신고가 더 들어올 수 있어 잠정치로 표시해요.</p>
        <p className="ko-copy mt-3 text-caption text-muted">지도는 선택 지역의 상위 단지 표본이에요. 전국 지수의 계산 대상과 달라요.</p>
        {summary && summary.universeCode === universeCode ? <dl className="mt-4 grid grid-cols-2 gap-4 tabular-nums" data-testid="index-public-summary">
          <div><dt className="text-caption text-muted">공개 자료 기준일</dt><dd className="mt-1 text-control font-semibold text-ink">{summary.snapshotDate}</dd></div>
          <div><dt className="text-caption text-muted">공개 표본 단지</dt><dd className="mt-1 text-control font-semibold text-ink">{summary.complexCount.toLocaleString("ko-KR")}개</dd></div>
        </dl> : <p className="mt-2 text-caption text-muted">{summaryStatus === "loading" ? "지도 표본 확인 중" : "지도 표본을 확인할 수 없어요."}</p>}
      </div>
    </section>
  );
}
