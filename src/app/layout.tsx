import Link from "next/link";
import { enabled as measureVisits } from "../lib/visits/model";
import { VisitCounter } from "../components/VisitCounter";
import { HomeV2Navigation } from "../components/home/v2/HomeV2Navigation";
import "../components/home/v3/home.css";
import { Suspense, type ReactNode } from "react";
import "./pretendard.css";
import "./globals.css";
import { PublicationAutoRefresh } from "../components/home/PublicationAutoRefresh";
import { LimitedBetaNotice } from "../components/home/LimitedBetaNotice";
import { SiteUpdateNotice } from "../components/home/SiteUpdateNotice";

const siteTitle = "KOAPTIX | 우리 아파트 순위 찾기";

export const metadata = {
  metadataBase: new URL('https://www.koaptix.com'),
  verification: { other: { "naver-site-verification": "4896d03b490f1e7053366e354e82c0d9f078ebf0" } },
  title: siteTitle,
  description: "우리 아파트는 몇 등일까요? 실제 거래와 세대수로 추정한 단지 전체의 가치와 전국·지역별 순위를 확인해 보세요. 공식 가격지수나 투자 추천이 아닙니다.",
  openGraph: {
    title: siteTitle,
    description: "우리 아파트는 몇 등일까요? KOAPTIX에서 단지 전체의 추정 가치와 전국·지역별 순위를 찾아보세요. 투자 추천이 아닌 참고 정보입니다.",
    url: "https://www.koaptix.com", // 의장님의 본섭 주소!
    siteName: "KOAPTIX",
    locale: "ko_KR",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  return (
    <html lang="ko" data-theme="night" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: `try { document.documentElement.dataset.theme = localStorage.getItem("koaptix-theme-mode") === "day" ? "day" : "night"; } catch {}` }} />
      </head>
      <body data-koaptix-release={process.env.NEXT_PUBLIC_KOAPTIX_RELEASE}>
        <Suspense fallback={<nav aria-label="주요 메뉴"><Link prefetch={false} href="/">KOAPTIX 홈</Link> · <Link prefetch={false} href="/ranking">랭킹</Link></nav>}><HomeV2Navigation /></Suspense>
        <LimitedBetaNotice />
        <SiteUpdateNotice />
        {measureVisits && <VisitCounter />}
        <PublicationAutoRefresh>{children}</PublicationAutoRefresh>
        <footer className="border-t border-[var(--ko-border)] bg-surface px-5 pb-20 pt-6 text-center">
          <nav aria-label="서비스 정보" className="mx-auto flex max-w-3xl flex-wrap items-center justify-center gap-x-5">
            {([["/about","운영자 소개"],["/contact","문의"],["/terms","이용약관"],["/privacy","개인정보 처리방침"]] as const).map(([href,name])=>
              <Link key={href} prefetch={false} href={href} className="inline-flex min-h-11 items-center text-sm font-semibold text-ink underline underline-offset-4">{name}</Link>)}
            {measureVisits && <Link href="/privacy#visits" prefetch={false}
              className="inline-flex min-h-11 items-center text-sm font-semibold text-ink underline underline-offset-4">방문 통계 설정</Link>}
          </nav>
          <p className="text-xs leading-6 text-muted">KOAPTIX · 신고 정정과 해제에 따라 자료가 달라질 수 있습니다.</p>
        </footer>
      </body>
    </html>
  );
}
