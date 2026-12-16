import Link from "next/link";
import { getFeatured, getInsights, insightPath, insightsOrigin, isEditorialPreview, issueDate, type Insight } from "../../lib/koaptix/insights";
import { InsightShare } from "./InsightShare";
import styles from "../home/v3/HomeEditorial.module.css";

export function Byline({ article }: {article:Insight}) {
  return <span>{article.author} · <time dateTime={article.publishedAt}>{issueDate(article.publishedAt)}</time></span>;
}
export function FeaturedInsight() {
  const a=getFeatured();
  if (!a) return null;
  return <aside className={styles.feature} aria-label="대표 인사이트">
    <Link className={styles.featureLink} href={insightPath(a)} prefetch={false} data-insight-action="featured" data-insight-slug={a.slug}>
      <div className={styles.featureMeta}><span className={styles.kicker}>KOAPTIX INSIGHTS</span><span className={styles.featureType}>{a.category}</span></div>
      <div className="observer-feature-body"><h2 className={styles.featureTitle}>{a.title}</h2><p className={styles.featureCopy}>{a.summary}</p></div>
      <div className="observer-feature-stat"><strong>{a.featureValue}</strong><span>{a.featureLabel}<br/>{a.asOf} 기준</span></div>
      <div className={styles.featureFoot}><span className={styles.published}><Byline article={a}/></span><span className={styles.action}>콘텐츠 읽기 ↗</span></div>
    </Link>
  </aside>;
}
export function ArticleCard({ article, source = "index" }: { article: Insight; source?: string }) {
  const href = insightPath(article);
  const showLatestMap = source === "recent" && article.slug === "capital-across-the-published-map";
  return (
    <article className="oy-card">
      <Link className="oy-card-link" href={href} prefetch={false} aria-label={article.title}
        data-insight-action={source} data-insight-slug={article.slug}>
        <span className="oy-category">{article.category}</span>
        <h3>{article.title}</h3>
        <p>{article.summary}</p>
      </Link>
      <div className="oy-card-footer">
        <small><Byline article={article}/>{showLatestMap && " 발행"}</small>
        {showLatestMap && (
          <Link className="oy-card-map" href="/map?universe=KOREA_ALL" prefetch={false}>
            최신 지도 보기 <span aria-hidden="true">↗</span>
          </Link>
        )}
        {source === "index" && !isEditorialPreview && <InsightShare title={article.title} url={insightsOrigin + href}/>}
      </div>
    </article>
  );
}
export function HomeEditorialInsights() {
  const featured=getFeatured();
  const recent=getInsights().filter(a=>a.slug!==featured?.slug).slice(0,3);
  return <section id="koaptix-insights" tabIndex={-1} className="oy-recent" aria-labelledby="editorial-title">
    <div className="oy-section-head"><div><span className="oy-category">KOAPTIX INSIGHTS</span><h2 id="editorial-title">코앱틱스의 생각</h2></div><Link href="/insights">전체 글 보기 ↗</Link></div>
    <div className="oy-cards">{recent.map(a=><ArticleCard key={a.slug} article={a} source="recent"/>)}</div>
  </section>;
}
