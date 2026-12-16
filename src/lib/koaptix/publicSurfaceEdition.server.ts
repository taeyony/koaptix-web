import "server-only";
import { NextRequest } from "next/server";
import { GET as getMap } from "../../app/api/map/route";
import { GET as getRanking } from "../../app/api/ranking/route";
import type { MapPayload } from "../../components/home/v2/CapitalMapV2";
import { REGIONAL_BOARDS } from "./jeonnamGwangju";
import { detailMapPath, summarizePublishedMap } from "./mapPresentation";
import { readRegionalBoards } from "./regionalPublishedDirectory";

export async function readPublicMap(code: string, detail = false) {
  try {
    const path = detail ? detailMapPath(code) : "/api/map?" + new URLSearchParams({universe_code: code, aggregation: "top1000"});
    const req = new NextRequest("http://localhost" + path);
    const response = await getMap(req);
    if (!response.ok) return null;
    const payload: MapPayload = await response.json();
    const summary = summarizePublishedMap(payload, code);
    if (!summary || !payload.generation_id || !payload.publication_event_id || !payload.published_at || !payload.publication_version) return null;
    return { payload, summary };
  } catch { return null; }
}

export async function readCurrentRegionalBoards() {
  try {
    const boards = await Promise.all(REGIONAL_BOARDS.map(async code => {
      const req = new NextRequest("http://localhost/api/ranking?" + new URLSearchParams({universe_code: code, limit: "1000"}));
      const response = await getRanking(req);
      if (!response.ok) throw Error("Regional ranking unavailable");
      return response.json();
    }));
    const first = boards[0];
    return readRegionalBoards(boards, [first.publication_version, first.generation_id, first.publication_event_id, first.published_at].join(":"));
  } catch { return null; }
}
