import { complexDirectoryHref, publishedDirectoryHref, INTEGRATED_DIRECTORY_SCOPE, type DirectoryFilters } from "../lib/koaptix/regionComplexDirectory";

export function DirectoryModeNav({ filters, active, publishedArea = false }: {
  filters: DirectoryFilters; active: "published" | "directory" | "amount"; publishedArea?: boolean;
}) {
  const integrated = publishedArea || filters.universe === INTEGRATED_DIRECTORY_SCOPE;
  const region = integrated ? INTEGRATED_DIRECTORY_SCOPE : filters.universe;
  const current = active === "published" && integrated ? filters.universe : active;
  const boards = integrated ? [
    { key: "GWANGJU_ALL", text: "광주권 공표 순위" },
    { key: "JEONNAM_ALL", text: "전남권 공표 순위" },
  ].map(({key,text}) => {
    const sameBoard = filters.universe === key;
    const href = publishedDirectoryHref({ universe:key, q:filters.q, district:sameBoard ? filters.district : undefined });
    return {key, text, href:href + "&area=" + INTEGRATED_DIRECTORY_SCOPE};
  }) : [{ key: "published", text: "공표 순위", href: publishedDirectoryHref(filters) }];
  const options = [
    ...boards,
    { key: "jigu", text: "지구 순위", href: "/regions/jigu" },
    { key: "dong", text: "동 순위", href: "/regions/dong?" + new URLSearchParams({region:filters.universe, district:filters.district || ""}).toString() },
    { key: "amount", text: "시총순", href: complexDirectoryHref({...filters, universe:region, order:"amount"}) },
    { key: "directory", text: "단지명순", href: complexDirectoryHref({...filters, universe:region, order:"name", asOf:undefined}) },
  ];
  return <nav aria-label="단지 목록 선택" data-testid="directory-mode-switch" className="flex flex-wrap gap-2">
    {options.map(item => <a key={item.key} href={item.href} aria-current={current === item.key ? "page" : undefined}
      className={`inline-flex min-h-11 items-center rounded-lg border px-4 font-semibold ${current === item.key ? "border-accent bg-[var(--ko-accent-soft)] text-accent" : "border-[var(--ko-border)] text-muted hover:text-ink"}`}>
      {item.text}
    </a>)}
  </nav>;
}
