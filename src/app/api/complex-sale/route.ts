import { getLocalSaleSnapshot } from "../../../lib/koaptix/complexFacts.server";

export function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("complexId");
  if (!id || !/^[1-9]\d{0,9}$/.test(id)) {
    return Response.json({error: "단지 번호를 확인해 주세요."}, {status: 400});
  }
  return Response.json(
    {complexId: id, latestSale: getLocalSaleSnapshot(id)?.latestSale ?? null},
    {headers: {"Cache-Control": "public, max-age=0, s-maxage=300"}},
  );
}
