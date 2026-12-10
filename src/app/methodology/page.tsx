import type { Metadata } from "next";
import { weeklyMarketCapMethod as method } from "../../lib/koaptix/marketCapMethodology";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "단지 시가총액 계산 방법 | KOAPTIX",
  description: "면적별 대표가격을 구하는 방법과 개정 산식의 적용 기준일을 확인하세요.",
  alternates: { canonical: "/methodology" },
};

export default function MethodologyPage() {
  return (
    <main className="mx-auto max-w-2xl px-5 py-10 text-ink sm:px-8">
      <h1 className="text-3xl font-bold">단지 시가총액 계산 방법</h1>
      <p className="mt-4 leading-copy">면적군별 대표가격에 해당 세대수를 곱한 뒤 합산해 단지 전체의 시가총액을 추정합니다.</p>
      <section className="mt-8" aria-labelledby="weekly-method">
        <h2 id="weekly-method" className="text-xl font-bold">주간 계산의 거래 선택 기준</h2>
        <p className="mt-3 leading-copy">{method.pricing}</p>
        <p className="mt-3 leading-copy">{method.tieDay}</p>
        <p className="mt-3 leading-copy text-muted">예를 들어 가장 최근 날짜에 2건, 그 전날에 3건이 거래됐다면 5건의 평균을 씁니다.</p>
      </section>
      <section className="mt-8" aria-labelledby="coverage">
        <h2 id="coverage" className="text-xl font-bold">거래와 세대수 확인 기준</h2>
        <p className="mt-3 leading-copy">{method.coverage}</p>
      </section>
      <section className="mt-8" aria-labelledby="history">
        <h2 id="history" className="text-xl font-bold">8월 전국 순위와 기존 차트</h2>
        <p className="mt-3 leading-copy">{method.history}</p>
      </section>
    </main>
  );
}
