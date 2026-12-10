import type { Metadata } from "next";
import { getInsights } from "../../lib/koaptix/insights";
import { ArticleCard } from "../../components/insights/EditionCards";
import { InsightArchive } from "../../components/insights/InsightArchive";
import { InsightEvents } from "../../components/insights/InsightEvents";
export const metadata: Metadata = {
  title:"코앱틱스의 생각 | KOAPTIX",description:"공개 실거래·단지 순위·지역 지도에서 읽은 데이터 이야기. 관측자 Y가 분석 기준일과 근거를 함께 소개합니다.",
  alternates:{canonical:"/insights",types:{"application/rss+xml":"/insights/feed.xml"}},
  openGraph:{title:"코앱틱스의 생각",description:"관측자 Y가 읽어주는 KOAPTIX의 공개 데이터",type:"website",url:"/insights",locale:"ko_KR",siteName:"KOAPTIX"}
};
export default function Index() {
  const articles=getInsights();
  return <main id="article-content" className="oy-page" tabIndex={-1}><InsightEvents/>
    <header className="oy-index-head"><span className="oy-category">KOAPTIX INSIGHTS</span>
    <h1>코앱틱스의 생각</h1><p>한 채의 거래에서 한 지역의 순위까지. 관측자 Y와 함께 숫자와 그 근거를 살펴보세요.</p></header>
    {articles.length ? (
      <InsightArchive count={articles.length}>
        {articles.map(article => <ArticleCard key={article.slug} article={article}/>)}
      </InsightArchive>
    ) : <p>아직 공개된 글이 없습니다.</p>}
    <aside className="oy-policy" id="editorial-policy"><h2>관측자 Y와 편집 원칙</h2>
    <p>관측자 Y는 KOAPTIX의 공식 데이터 해설 페르소나입니다. AI는 초안과 표현을 돕고, 공개된 순위·실거래·지도에서 수치와 출처를 코드로 대조합니다. 정해진 통계 설명을 벗어난 해석은 편집 검토를 거칩니다.</p>
    <p>글에 담긴 표는 분석 당시의 자료를 보여줍니다. 원자료가 철회되면 해당 글을 다시 검토합니다.</p></aside>
  </main>;
}
