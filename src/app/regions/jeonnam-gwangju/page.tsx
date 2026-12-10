import type { Metadata } from "next";
import Link from "next/link";
import { readCurrentRegionalBoards, readPublicMap } from "../../../lib/koaptix/publicSurfaceEdition.server";
import { redirect } from "next/navigation";
import { complexDirectoryHref, INTEGRATED_DIRECTORY_SCOPE } from "../../../lib/koaptix/regionComplexDirectory";
import { SPECIAL_CITY } from "../../../lib/koaptix/jeonnamGwangju";
import RegionDirectory from "./RegionDirectory";
import { integratedRegionLocations } from "../../../lib/koaptix/scopedDirectory.server";

export const metadata: Metadata = { title: SPECIAL_CITY + " 아파트 찾기 | KOAPTIX" };

export default async function Page({ searchParams }: {searchParams: Promise<Record<string,string | string[] | undefined>>}) {
  const params = await searchParams;
  const text = (key: string) => typeof params[key] === "string" ? params[key] : "";
  if (params.view !== "published" && params.view !== "map") {
    redirect(complexDirectoryHref({universe:INTEGRATED_DIRECTORY_SCOPE, district:text("district"), q:text("q"), asOf:text("asOf")}));
  }
  const mapOpen = params.view === "map";
  const directory = mapOpen ? null : await readCurrentRegionalBoards();
  const map = mapOpen ? await readPublicMap("KOREA_ALL") : null;
  const queryString = new URLSearchParams(["view","q","district","asOf"].map(key => [key,text(key)])).toString();
  return <main className="mx-auto min-h-screen max-w-4xl px-4 py-8 text-ink sm:px-8">
    <Link href="/" prefetch={false} className="ko-text-link">KOAPTIX 홈</Link>
    <h1 className="mt-6 text-3xl font-bold">{SPECIAL_CITY}</h1>
    <RegionDirectory key={map?.payload.publication_event_id ?? directory?.stamp ?? queryString} queryString={queryString} initialMap={map?.payload ?? null} initialDirectory={directory} locations={integratedRegionLocations()} />
  </main>;
}
