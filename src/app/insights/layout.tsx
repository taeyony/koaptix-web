import type { ReactNode } from "react";
import Link from "next/link";
import { isEditorialPreview } from "../../lib/koaptix/insights";
import "./insights.css";

export default function InsightsLayout({children}:{children:ReactNode}) {
  return <div className="oy-publication">
    <a className="oy-skip" href="#article-content">본문 바로가기</a>
    {isEditorialPreview && <p className="oy-preview">로컬 편집 미리보기</p>}
    {children}
    <footer className="oy-foot"><Link href="/">KOAPTIX 홈</Link><Link href="/insights">콘텐츠 목록</Link><a href="/insights/feed.xml">RSS 구독</a><Link href="/methodology">산정 기준</Link></footer>
  </div>;
}
