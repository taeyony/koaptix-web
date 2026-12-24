import { findEstimate } from "../../../lib/koaptix/estimatedPublication.server";
import { reviewName, previousChartName } from "../../../lib/koaptix/rentalReview.server";
import { nationalPointer, topDetail } from "../../../lib/koaptix/topDetail.server";
import { frequencyForSite, previousFrequency } from "../../../components/TradeFrequencyCard";
import { getLocalComplexFacts, getFactsRankForPublication } from "../../../lib/koaptix/complexFacts.server";
import { getPublicPageComplexResult } from "../../../lib/koaptix/publicPageData";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const id = params.get("complexId");
  if (!id || !/^[1-9]\d{0,9}$/.test(id)) return Response.json({error: "단지 번호를 확인해 주세요."}, {status: 400});
  const state = await topDetail(id);
  if (state?.kind === "missing") return Response.json({error:"단지 정보를 확인할 수 없어요."},
    {status:503, headers:{"Cache-Control":"no-store"}});
  const quote = state?.kind === "estimate" ? state.quote : undefined;
  if (quote && !findEstimate(id, await nationalPointer()) && !previousChartName(id, await nationalPointer())) {
    return Response.json({id, name:quote.name, quote, frequency:null}, {headers:{"Cache-Control":"no-store"}});
  }
  const result = await getPublicPageComplexResult(id, params.get("universe") || "KOREA_ALL");
  const facts = getLocalComplexFacts(id);
  const rank = result.row && result.row.universe_code !== "KOREA_ALL" ? undefined : getFactsRankForPublication(id, result);
  const archived = previousFrequency(facts?.valuation?.groups, facts?.households, rank?.sourceCutoff);
  const frequency = await frequencyForSite({id, archived, pointer: result.row});
  const current = await nationalPointer();
  const previous = result.status === "not_found" ? previousChartName(id, current) : undefined;
  return Response.json({id, name: quote?.name ?? previous ?? facts?.name, quote:quote?.previous ? quote : undefined, previousChart: previous ? true : undefined, frequency, estimate: findEstimate(id, current), review: reviewName(id, current)}, {headers: {"Cache-Control": "no-store"}});
}
