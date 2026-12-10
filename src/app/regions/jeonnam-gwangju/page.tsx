import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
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
  return <main className="mx-auto min-h-screen max-w-4xl px-4 py-8 text-ink sm:px-8">
    <Link href="/" prefetch={false} className="ko-text-link">KOAPTIX 홈</Link>
    <h1 className="mt-6 text-3xl font-bold">{SPECIAL_CITY}</h1>
    <Suspense fallback={<p role="status" className="mt-4">공개 단지를 불러오고 있어요.</p>}>
      <RegionDirectory locations={integratedRegionLocations()} />
    </Suspense>
  </main>;
}
