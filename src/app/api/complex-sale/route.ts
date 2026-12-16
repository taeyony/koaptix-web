import { weeklySaleRecord } from "../../../lib/koaptix/weeklySales.server";
import { summarizeLatestSales, ARCHIVED_SALES_AS_OF } from "../../../lib/koaptix/salePresentation";
import { getLocalSaleSnapshot } from "../../../lib/koaptix/complexFacts.server";

export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("complexId");
  if (!id || !/^[1-9]\d{0,9}$/.test(id)) {
    return Response.json({error: "단지 번호를 확인해 주세요."}, {status: 400});
  }
  const weekly = await weeklySaleRecord(id);
  return Response.json(
    {complexId: id, confirmedOnly: weekly?.confirmedOnly === true, asOf: weekly?.asOf ?? ARCHIVED_SALES_AS_OF, latestSale: weekly ? summarizeLatestSales(weekly.sales) : getLocalSaleSnapshot(id)?.latestSale ?? null},
    {headers: {"Cache-Control": "no-store"}},
  );
}
