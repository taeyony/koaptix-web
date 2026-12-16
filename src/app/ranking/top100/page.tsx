import { ResearchNote } from "../../../components/ResearchNote";
import { EstimateNote } from "../../../components/EstimateNote";
import { findEstimate } from "../../../lib/koaptix/estimatedPublication.server";
import { notFound,redirect } from "next/navigation";
import { currentTop100 } from "../../../lib/koaptix/top100.server";
import { getHomeRankDate } from "../../../lib/koaptix/queries";
import { SiteView } from "../../../components/study/Top100";
export const dynamic="force-dynamic";
export const metadata={robots:{index:false,follow:true}};
export default async function RankSite({searchParams}:{searchParams:Promise<{site?:string}>}){
 const {site}=await searchParams;
 if(!site) redirect("/ranking");
 const pointer=await getHomeRankDate("KOREA_ALL").catch(()=>null);
 const board=currentTop100(pointer);
 if(!board) redirect("/ranking");
 const row=board.rows.find(r=>r.id===site);
 if(!row) notFound();
 const estimate = findEstimate(row.id,pointer);
 return <SiteView row={row} back="/ranking">
   {estimate ? <EstimateNote row={estimate}/> : <ResearchNote row={row} pointer={pointer}/>}
 </SiteView>;
}
