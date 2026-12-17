import { share,card,fallback } from "./share/cards";
import type { Metadata } from "next";
import { getPublicPageComparison, PUBLIC_SITE_ORIGIN } from "./publicPageData";
import { buildComparisonSharePath } from "./complexShare";

const METADATA_BASE = new URL(PUBLIC_SITE_ORIGIN);

export async function buildComplexMetadata(complexId?: string | null, universeCode = "KOREA_ALL"): Promise<Metadata> {
  const id=complexId??"";
  const path="/complex/"+encodeURIComponent(id)+(universeCode==="KOREA_ALL" ? "" : "?"+new URLSearchParams({universe:universeCode}));
  const key=universeCode==="KOREA_ALL"?id:id+"@"+universeCode;
  const data=card("complex",key);
  return {
    ...share("complex",path,key), metadataBase: METADATA_BASE,
    alternates:{canonical:path},
    ...(data===fallback || !data.position?.endsWith("위") ? {robots:{index:false,follow:true}} : {})
  };
}

export async function buildComparisonMetadata(ids: readonly string[], universeCode: string, sharedDate?: string): Promise<Metadata | null> {
  if (ids.length !== 2) return null;
  const facts = await getPublicPageComparison(ids[0], ids[1], universeCode);
  if (!facts) return null;
  const date = facts.publication.snapshot_date;
  const sharePath = buildComparisonSharePath(ids, universeCode, sharedDate ?? date);
  if (!sharePath) return null;
  const title = `${facts.title} | KOAPTIX 단지 비교`;
  const changed = sharedDate && sharedDate !== date ? `공유 당시 ${sharedDate} · 현재 공개 ${date} 기준. ` : "";
  const description = `${changed}${facts.scopeLabel} · ${date} 기준 · ${facts.differenceLabel} 단지 전체의 추정 가치이며 집 한 채의 가격이 아닙니다.`;
  const imagePath = `/ranking/share-image?${new URLSearchParams({ universe: universeCode, compare: ids.join(","), comparisonDate: date, publication: facts.publication.publication_event_id })}`;
  return { metadataBase: METADATA_BASE, title, description, alternates: { canonical: sharePath }, robots: { index: false, follow: true },
    openGraph: { title, description, url: sharePath, type: "website", images: [{ url: imagePath, width: 1200, height: 630, alt: `${facts.title} · ${date} 기준 단지 전체 추정 시가총액 비교` }] },
    twitter: { card: "summary_large_image", title, description, images: [imagePath] } };
}
