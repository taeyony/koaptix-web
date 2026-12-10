import Link from "next/link";
import { LAUNCH_COPY } from "../BetaDisclosure";
import FormulaExplainer from "../FormulaExplainer";
import "./market.css";

type CapitalProps = {
  totalMarketCapLabel: string | null;
  currentnessDate: string | null;
  aggregateComplexCount: number | null;
  dataAvailable: boolean;
};

export function HomeCapitalOverview({
  totalMarketCapLabel, currentnessDate, aggregateComplexCount, dataAvailable,
}: CapitalProps) {
  const hasScope = currentnessDate && aggregateComplexCount !== null &&
    Number.isSafeInteger(aggregateComplexCount) && aggregateComplexCount > 0;
  const amount = hasScope ? totalMarketCapLabel?.trim() : null;
  const scopeSummary = hasScope
    ? `${currentnessDate} 기준, 전국 ${aggregateComplexCount.toLocaleString("ko-KR")}개 단지의 추정 가치를 더했어요. 순위표와 지도에서는 각 화면의 집계 범위를 확인하세요.`
    : "언제, 어느 단지까지 집계했는지 확인하고 있어요. 순위표와 지도에서 각각의 기준일과 범위를 볼 수 있어요.";
  return (
    <section className="v3-capital v3-shell" aria-labelledby="v3-capital-title" data-scope={hasScope ? "confirmed" : "pending"}>
      <div className="v3-capital-summary">
        <p className="v3-market-label">CAPITAL OVERVIEW</p>
        <h2 id="v3-capital-title">전국에서 집계한 단지의 추정 가치 합계</h2>
        <p className="v3-capital-value" data-pending={!amount || amount === "—" || amount === "-"}>
          {amount && amount !== "—" && amount !== "-" ? amount : "집계 확인 중"}
        </p>
      </div>
      <dl className="v3-capital-meta" data-testid="aggregate-scope">
        <div>
          <dt>집계 기준일</dt>
          <dd>{hasScope ? <time dateTime={currentnessDate}>{currentnessDate}</time> : "확인 중"}</dd>
        </div>
        <div>
          <dt>포함 단지</dt>
          <dd>{hasScope ? <>{aggregateComplexCount.toLocaleString("ko-KR")}개 단지</> : "범위 확인 중"}</dd>
        </div>
      </dl>
      <div className="v3-capital-source">
        <p>{dataAvailable ? "이 합계와 공개 순위는 집계 범위가 달라요." : "합계를 불러오지 못했어요. 순위표와 지도에서 공개 범위를 확인하세요."}</p>
        {!hasScope && <span className="v3-capital-mobile-note" aria-hidden="true">기준일과 포함 단지 확인 중</span>}
        <FormulaExplainer title="합계와 순위, 어떻게 계산하나요?" triggerLabel="계산 방법 보기" scopeSummary={scopeSummary} />
      </div>
    </section>
  );
}

export function HomeMarketFooter() {
  return (
    <footer className="v3-market-footer">
      <div className="v3-shell v3-footer-inner">
        <div>
          <h2>데이터 출처와 산정 기준</h2>
          <p>국토교통부 매매 실거래 신고자료와 면적별 세대수를 바탕으로 단지 전체의 가치를 추정합니다.</p>
        </div>
        <nav aria-label="산정 기준 안내">
          <Link prefetch={false} href="/methodology#weekly-method">순위 계산 방법</Link>
          <Link prefetch={false} href="/methodology#coverage">거래·세대수 기준</Link>
          <Link prefetch={false} href="/beta#beta-scope">데이터 공개 범위</Link>
        </nav>
        <div className="v3-footer-fineprint">
          <strong>KOAPTIX</strong>
          <p>{LAUNCH_COPY.compactBeta}</p>
        </div>
      </div>
    </footer>
  );
}
