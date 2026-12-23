import { PublishedBlock } from "../PublicationAutoRefresh";
import { Suspense } from "react";
import RankingDataDates from "../RankingDataDates";
import Link from "next/link";

import { Weekly } from "./Weekly";
import series from "../../../lib/koaptix/data/weekly-chain.json";
import { FeaturedInsight, HomeEditorialInsights } from "../v3/HomeEditorial";
import { HomeMarketFooter } from "../v3/HomeMarketFrame";
import "../v3/home.css";
import "../../insights/cards.css";
import { InsightEvents } from "../../insights/InsightEvents";
import { HomeV2MarketOverview } from "./HomeV2MarketOverview";
import { HomeV2LiveBoard } from "./HomeV2LiveBoard";
import { HomeV2Search } from "./HomeV2Search";

type HomeV2TerminalProps = {
  edition: import("../../../lib/koaptix/homeMapEdition.server").HomeMapEdition | null;
  universeCode: string;
  universeLabel: string;
  universeUnavailable: boolean;
};

export function HomeV2Terminal({
  edition,
  universeCode,
  universeLabel,
  universeUnavailable,
}: HomeV2TerminalProps) {
  const national = universeCode === "KOREA_ALL";
  const showIndex = national && series.available;
  const current = edition && series.date === edition.snapshotDate &&
    series.version === edition.version && series.generation === edition.generation &&
    series.event === edition.event && series.points.length >= 53;
  return (
    <main className="home-v2 home-v3 min-h-screen antialiased" data-universe-code={universeCode} data-universe-unavailable={universeUnavailable ? "true" : "false"}>
      <InsightEvents />
      <a href="#koaptix-500" className="v3-skip">랭킹으로 바로가기</a>

      <header className="v3-hero">
        <div className={showIndex ? "v3-shell wk-grid" : "v3-shell v3-hero-search"}>
        <div id="home-search" tabIndex={-1} className="v3-hero-search">
          <p className="v3-hero-scope">아파트 시가총액 랭킹 <span>{universeLabel}</span></p>
          <h1>우리 아파트 <em>실거래가와 순위</em></h1>
          <p className="v3-hero-copy">한 채의 매매 기록을 찾아보세요. 단지 전체 가치는 실거래가와 세대수로 추정해요.</p>
          <HomeV2Search key={universeCode} universeCode={universeCode} presentation="landing" />
        </div>
        {showIndex && <PublishedBlock edition={[series.version, series.generation, series.event].join(":")} fallback={<Weekly data={null} />}>
          <Weekly data={current ? series : null} />
        </PublishedBlock>}
          <Link href="/play#play-top-title" prefetch={false} data-testid="home-play-entry" className="v3-hero-play">
            전국 TOP 5 둘러보기 <span aria-hidden="true">↗</span>
          </Link>
        </div>
      </header>

      <div className="v3-shell v3-market-grid">
        <Suspense fallback={<div className="py-7 text-xs text-muted">
          <RankingDataDates snapshotDate={edition?.snapshotDate ?? null} publishedAt={edition?.publishedAt} pending />
          <p role="status">랭킹 준비 중</p>
        </div>}>
          <HomeV2LiveBoard initialEdition={edition} key={universeCode} universeCode={universeCode} universeLabel={universeLabel} universeUnavailable={universeUnavailable}>
            <div className="oy-home-feature"><FeaturedInsight /></div>
            <HomeV2MarketOverview key={universeCode} universeCode={universeCode} universeLabel={universeLabel} universeUnavailable={universeUnavailable}>
              <HomeEditorialInsights />
            </HomeV2MarketOverview>
          </HomeV2LiveBoard>
        </Suspense>
      </div>

      <HomeMarketFooter />
    </main>
  );
}
