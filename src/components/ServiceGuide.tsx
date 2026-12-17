import { share } from "../lib/koaptix/share/cards";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { effective } from "../lib/koaptix/policyDate";
import styles from "../app/privacy/privacy.module.css";

const email = "koaptix@gmail.com";
const pages = {
  about: ["운영자 소개", "KOAPTIX 운영팀이 공개 자료로 아파트 단지의 시가총액과 순위를 계산하는 방법을 소개합니다."],
  contact: ["문의하기", "자료 정정과 이용 불편, 개인정보 관련 요청을 이메일로 보내는 방법을 안내합니다."],
  terms: ["이용약관", "KOAPTIX의 자료 이용 조건과 서비스 변경, 오류 정정 절차를 안내합니다."],
  privacy: ["개인정보 처리방침", "검색과 지도, 관심목록, 문의 메일에서 처리하는 정보와 보관 기간, 권리 행사 방법을 안내합니다."],
} as const;
type Page = keyof typeof pages;

export function guideMetadata(page: Page): Metadata {
  const [name, description] = pages[page];
  const title = name + " | KOAPTIX";
  const url = "/" + page;
  const card = share("default", url);
  return {
    title, description, alternates: { canonical: url }, robots: { index: true, follow: true },
    openGraph: { ...card.openGraph, title, description, url, type: "website", siteName: "KOAPTIX", locale: "ko_KR" },
    twitter: { card: "summary_large_image", title, description, images: card.twitter?.images },
  };
}
export function Mail() {
  return <a href={"mailto:" + email} className={styles.email}>{email}</a>;
}
export function MailPolicy() {
  return <p>문의 메일은 Google의 Gmail로 받습니다. 문의 처리 완료 후 1년간 보관하고, 기간이 끝나면 첨부파일과 답장을 포함해 휴지통에서도 영구 삭제합니다.</p>;
}
export function Guide({page, intro, children}: {page: Page; intro: ReactNode; children: ReactNode}) {
  const [year, month, day] = effective.split("-");
  return <main className={styles.policy}>
    <header>
      <p className={styles.brand}><Link href="/" prefetch={false}>KOAPTIX</Link><span>서비스 안내</span></p>
      <h1>{pages[page][0]}</h1>
      <p className={styles.lead}>{intro}</p>
      <p className={styles.byline}>
        <span>KOAPTIX 운영팀</span>
        {(page === "privacy" || page === "terms") &&
          <time dateTime={effective}>시행일 {year}년 {Number(month)}월 {Number(day)}일</time>}
      </p>
    </header>
    <nav className={styles.tabs} aria-label="서비스 안내">
      {(Object.keys(pages) as Page[]).map(k =>
        <Link href={"/" + k} prefetch={false} key={k} aria-current={page === k ? "page" : undefined}>{pages[k][0]}</Link>
      )}
    </nav>
    {children}
    <aside className={styles.contact} aria-label="이메일 문의">
      <strong>{page === "privacy" ? "KOAPTIX 개인정보 담당" : "KOAPTIX 운영팀"}</strong>
      <Mail />
    </aside>
  </main>;
}

