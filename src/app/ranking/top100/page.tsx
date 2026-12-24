import { DatedEstimate } from "../../../components/EstimateQuote";
import { estimateMetadata } from "../../../lib/koaptix/metadata";
import { topDetail, nationalPointer } from "../../../lib/koaptix/topDetail.server";
import { share } from "../../../lib/koaptix/share/cards";
import { ResearchNote } from "../../../components/ResearchNote";
import { EstimateNote } from "../../../components/EstimateNote";
import { findEstimate } from "../../../lib/koaptix/estimatedPublication.server";
import { notFound,redirect } from "next/navigation";
import { currentTop100 } from "../../../lib/koaptix/top100.server";
import { SiteView } from "../../../components/study/Top100";
export const dynamic="force-dynamic";
export async function generateMetadata({searchParams}:{searchParams:Promise<{site?:string}>}){
 const {site}=await searchParams;
 const meta=site ? await estimateMetadata(site,"/ranking/top100?site="+encodeURIComponent(site),"site"):null;
 if(meta) return {...meta,robots:{index:false,follow:true}};
 return {...(site?share("site","/ranking/top100?site="+encodeURIComponent(site),site):share("top","/ranking")),robots:{index:false,follow:true}};
}
export default async function RankSite({searchParams}:{searchParams:Promise<{site?:string}>}){
 const {site}=await searchParams;
 if(!site) redirect("/ranking");
 const state=await topDetail(site);
 if (state?.kind==="official") redirect("/complex/"+site);
 if (state?.kind==="missing") redirect("/ranking");
 if (state?.kind==="estimate" && state.quote.previous) return <main className="top-study">
   <a href="/ranking">← 전국 상위 100곳</a><h1>{state.quote.name}</h1><DatedEstimate quote={state.quote} />
 </main>;
 const pointer=await nationalPointer();
 const board=currentTop100(pointer);
 if(!board) redirect("/ranking");
 const row=board.rows.find(r=>r.id===site);
 if(!row) notFound();
 const estimate = findEstimate(row.id,pointer);
 return <SiteView row={row} back="/ranking">
   {estimate ? <EstimateNote row={estimate}/> : <ResearchNote row={row} pointer={pointer}/>}
 </SiteView>;
}
