import { notFound,redirect } from "next/navigation";
import { currentTop100 } from "../../../lib/koaptix/top100.server";
import { getHomeRankDate } from "../../../lib/koaptix/queries";
import { SiteView } from "../../../components/study/Top100";
export const dynamic="force-dynamic";
export const metadata={robots:{index:false,follow:true}};
export default async function RankSite({searchParams}:{searchParams:Promise<{site?:string}>}){
 const {site}=await searchParams;
 if(!site) redirect("/ranking");
 const board=currentTop100(await getHomeRankDate("KOREA_ALL").catch(()=>null));
 if(!board) redirect("/ranking");
 const row=board.rows.find(r=>r.id===site);
 if(!row) notFound();
 return <SiteView row={row} back="/ranking"/>;
}
