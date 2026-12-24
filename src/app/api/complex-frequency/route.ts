import { findEstimate } from "../../../lib/koaptix/estimatedPublication.server";
import { reviewName, previousChartName } from "../../../lib/koaptix/rentalReview.server";
import { getHomeRankDate } from "../../../lib/koaptix/queries";
import { frequencyForSite, previousFrequency } from "../../../components/TradeFrequencyCard";
import { getLocalComplexFacts, getFactsRankForPublication } from "../../../lib/koaptix/complexFacts.server";
import { getPublicPageComplexResult } from "../../../lib/koaptix/publicPageData";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const id = params.get("complexId");
  if (!id || !/^[1-9]\d{0,9}$/.test(id)) return Response.json({error: "단지 번호를 확인해 주세요."}, {status: 400});
  const result = await getPublicPageComplexResult(id, params.get("universe") || "KOREA_ALL");
  const facts = getLocalComplexFacts(id);
  const rank = result.row && result.row.universe_code !== "KOREA_ALL" ? undefined : getFactsRankForPublication(id, result);
  const archived = previousFrequency(facts?.valuation?.groups, facts?.households, rank?.sourceCutoff);
  const frequency = await frequencyForSite({id, archived, pointer: result.row});
  const current = await getHomeRankDate("KOREA_ALL").catch(() => null);
  const previous = result.status === "not_found" ? previousChartName(id, current) : undefined;
  return Response.json({id, name: previous ?? facts?.name, previousChart: previous ? true : undefined, frequency, estimate: findEstimate(id, current), review: reviewName(id, current)}, {headers: {"Cache-Control": "no-store"}});
}
