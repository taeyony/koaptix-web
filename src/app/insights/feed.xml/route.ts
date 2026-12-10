import { getInsights, insightPath, insightsOrigin } from "../../../lib/koaptix/insights";
export const dynamic="force-static";
const xml=(s:string)=>s.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
export function GET(){
  const items=getInsights().map(a=>{const url=xml(insightsOrigin+insightPath(a));return "<item><title>"+xml(a.title)+"</title><description>"+xml(a.summary)+"</description><link>"+url+"</link><guid>"+url+"</guid><pubDate>"+new Date(a.publishedAt).toUTCString()+"</pubDate></item>"}).join("");
  return new Response('<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>코앱틱스의 생각</title><link>'+insightsOrigin+"/insights</link><description>관측자 Y의 공개 데이터 해설</description><language>ko</language>"+items+"</channel></rss>",{headers:{"Content-Type":"application/rss+xml; charset=utf-8"}});
}
