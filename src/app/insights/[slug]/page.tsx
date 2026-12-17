import { share } from "../../../lib/koaptix/share/cards";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getInsight, getInsights, insightPath, insightsOrigin, isEditorialPreview, issueDate } from "../../../lib/koaptix/insights";
import { InsightEvents } from "../../../components/insights/InsightEvents";
import { InsightShare } from "../../../components/insights/InsightShare";
type Props={params:Promise<{slug:string}>};
export const dynamicParams=false;
export function generateStaticParams(){return getInsights().map(a=>({slug:a.slug}))}
export async function generateMetadata({params}:Props):Promise<Metadata>{
  const a=getInsight((await params).slug);if(!a)return {};
  const image=share("article",insightPath(a),a.slug);
  return {title:a.title+" | 코앱틱스의 생각",description:a.summary,authors:[{name:a.author,url:"/insights#editorial-policy"}],
    alternates:{canonical:insightPath(a)},openGraph:{...image.openGraph,type:"article",title:a.title,description:a.summary,url:insightPath(a),siteName:"KOAPTIX",locale:"ko_KR",publishedTime:a.publishedAt,modifiedTime:a.modifiedAt,authors:[a.author],section:a.category},
    twitter:image.twitter};
}
export default async function Article({params}:Props){
  const a=getInsight((await params).slug);if(!a)notFound();
  const all=getInsights(),next=all.length>1?all[(all.findIndex(x=>x.slug===a.slug)+1)%all.length]:null;
  const url=insightsOrigin+insightPath(a);
  const record={"@context":"https://schema.org","@type":"Article",headline:a.title,description:a.summary,url,mainEntityOfPage:url,inLanguage:"ko",
    datePublished:a.publishedAt,dateModified:a.modifiedAt,articleSection:a.category,author:{"@type":"Organization",name:a.author,url:insightsOrigin+"/insights#editorial-policy",parentOrganization:{"@type":"Organization",name:"KOAPTIX"}},publisher:{"@type":"Organization",name:"KOAPTIX",url:insightsOrigin}};
  return <main id="article-content" className="oy-article" tabIndex={-1}><InsightEvents article={a.slug}/>
    <script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(record).replace(/</g,"\\u003c")}}/>
    <article><header><div className="oy-article-actions"><Link className="oy-back" href="/insights">← 콘텐츠 목록</Link>
    {!isEditorialPreview && <InsightShare key={a.slug} title={a.title} url={url}/>}</div><p className="oy-category">{a.category}</p>
    <h1>{a.title}</h1><p className="oy-deck">{a.summary}</p>
    <dl className="oy-meta"><div><dt>필자</dt><dd><Link href="/insights#editorial-policy">{a.author}</Link></dd></div><div><dt>발행</dt><dd><time dateTime={a.publishedAt}>{issueDate(a.publishedAt)}</time></dd></div>
    <div><dt>수정</dt><dd><time dateTime={a.modifiedAt}>{issueDate(a.modifiedAt)}</time></dd></div><div><dt>분석 기준</dt><dd>{a.asOf}</dd></div></dl></header>
    {a.sections.map(([heading,body],i)=><section className="oy-prose" key={heading}><h2>{heading}</h2><p>{body}</p>
      {i===0 && <figure className="oy-figure"><table><caption>{a.table.caption}</caption><thead><tr>{a.table.columns.map((c,j)=><th scope="col" key={j}>{c}</th>)}</tr></thead>
      <tbody>{a.table.rows.map((row,j)=><tr key={j}>{row.map((value,k)=>k===0?<th scope="row" key={k}>{value}</th>:<td key={k}>{value}</td>)}</tr>)}</tbody></table>
      <figcaption>분석 기준 {a.asOf} · {a.sources[0]}</figcaption></figure>}</section>)}
    <aside className="oy-evidence"><h2>이 글의 근거</h2><dl><dt>분석 범위</dt><dd>{a.scope}</dd><dt>출처</dt><dd>{a.sources.join(" · ")}</dd>
    <dt>당시 면적별 대표가격</dt><dd>{a.method}</dd><dt>읽을 때 유의할 점</dt><dd>{a.limit}</dd>{a.revision>1 && <><dt>수정 내역</dt><dd>{a.revisionReason}</dd></>}</dl></aside>
    <section className="oy-related"><h2>관련 데이터 직접 보기</h2><p>링크에서는 현재 공개 중인 데이터를 확인할 수 있습니다.</p>
    {a.links.map(([label,href])=><Link key={href} prefetch={false} href={href} data-insight-action="related" data-insight-slug={a.slug}>{label} ↗</Link>)}</section>
    </article><nav className="oy-next" aria-label="다음 읽을거리"><Link href="/insights">← 전체 글</Link>
      {next && <Link href={insightPath(next)}>다음 글 · {next.title} →</Link>}</nav>
  </main>;
}
