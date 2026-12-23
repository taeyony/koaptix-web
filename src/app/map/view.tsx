import { verifyEdition } from "../../lib/koaptix/isrEdition.server";
import { share } from "../../lib/koaptix/share/cards";
import type { Metadata } from "next";
import { readPublicMap } from "../../lib/koaptix/publicSurfaceEdition.server";
import { mapDirectory } from "../../lib/koaptix/mapPresentation";
import { resolveUniverseRequest } from "../../lib/koaptix/universes";
import { NeonMapPage } from "../../components/home/NeonMapPage";

export const metadata: Metadata = {
  ...share("map","/map"),
  title: "지역별 시가총액 네온맵 | KOAPTIX",
  description: "공개 랭킹 최대 1,000개 아파트의 시가총액 분포를 카카오 지도에서 확인하세요. 지역 전체 시장의 합계가 아닌 공개 단지 표본입니다.",
  alternates: { canonical: "/map" },
};

export default async function MapPage({searchParams}: {searchParams?: Promise<{universe?: string | string[]}>}) {
  const params = (await searchParams) ?? {};
  const universe = Array.isArray(params.universe) ? params.universe[0] : params.universe;
  const scope = resolveUniverseRequest(universe ?? null, { capability: "map" });
  const result = scope.universeUnavailable ? null : await readPublicMap(scope.requestedUniverseCode, true);
  const payload = result?.payload;
  if (!searchParams) verifyEdition(payload);
  const directory = result && payload?.items ? mapDirectory(payload.items, result.summary,
    [payload.publication_version, payload.generation_id, payload.publication_event_id, payload.published_at].join(":")) : null;
  return <NeonMapPage key={scope.requestedUniverseCode} universe={universe ?? null} initialDirectory={directory} />;
}
