import type { Metadata } from "next";
import PlayPage from "../play/page";
import { LIMITED_BETA_SCOPE } from "../../lib/koaptix/limitedBeta";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "KOAPTIX 제한 beta | 공개된 기록에서 우리 단지 찾기",
  description: "공개된 아파트 순위와 추정 시가총액을 표시된 기준일로 살펴보는 제한 beta입니다. 전국 모든 아파트의 최신 정보를 제공하는 서비스가 아닙니다.",
  robots: { index: false, follow: false },
};

export default function LimitedBetaPage() {
  return <>
    <section id="beta-scope" aria-labelledby="beta-scope-title" data-testid="limited-beta-scope"
      className="border-b border-[var(--ko-border)] bg-surface px-5 py-8 text-ink sm:px-8">
      <div className="mx-auto max-w-4xl">
        <p className="text-caption font-semibold text-accent">첫 공개 · 읽기 전용 제한 beta</p>
        <h1 id="beta-scope-title" className="mt-2 text-2xl font-bold">공개된 기록에서 우리 단지를 찾아보세요</h1>
        <p className="mt-3 text-body leading-copy text-muted">최신 전국 서비스가 아닙니다. 순위와 시총은 각 화면에 표시된 기준일의 공개 기록이며, 이후의 거래나 가격 변화가 반영되지 않았을 수 있어요.</p>
        <dl className="mt-5 divide-y divide-[var(--ko-border)]">
          {LIMITED_BETA_SCOPE.map(item => <div key={item.feature} className="py-3 sm:grid sm:grid-cols-[12rem_1fr] sm:gap-4">
            <dt className="text-control font-semibold">{item.feature}</dt><dd className="mt-1 text-control leading-copy text-muted sm:mt-0">{item.scope}</dd>
          </div>)}
        </dl>
        <p className="mt-4 text-caption leading-copy text-muted">단지가 검색되지 않거나 순위가 없다고 해서 거래가 없거나 가치가 낮다는 뜻은 아닙니다. 기존 공개 기록을 보존하며 확인되지 않은 값은 표시하지 않아요. 불편한 점은 화면 위의 피드백 기능으로 복사해 전달해 주세요.</p>
      </div>
    </section>
    <PlayPage />
  </>;
}
