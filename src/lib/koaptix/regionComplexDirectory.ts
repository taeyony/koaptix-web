export const INTEGRATED_DIRECTORY_SCOPE = "JEONNAM_GWANGJU";

export type ValuationSubtotal = {
  amountKrw: number;
  pricedHouseholds: number;
  modeled?: { amountKrw: number; households: number; area: string; anchor: string };
};

export type RegionalSubtotal = ValuationSubtotal & {
  id: string; name: string; location: string; district: string; districtCode: string; province: string;
  date: string; totalHouseholds: number;
};

export function valuationSubtotalKrw(partial: ValuationSubtotal) {
  return partial.amountKrw + (partial.modeled?.amountKrw ?? 0);
}

export function directoryDateLabel(key: string) {
  if (key.startsWith("current:")) return { date: key.slice(8), basis: "전국 공표 시총" };
  return key.startsWith("published:")
    ? {date: key.slice("published:".length), basis: "당시 공표 시총"}
    : {date: key, basis: "참고 시총"};
}

export type DirectoryFilters = {
  universe: string;
  district?: string;
  q?: string;
  asOf?: string;
  order?: "amount" | "name";
};

export function complexDirectoryHref({universe, district, q, asOf, order}: DirectoryFilters, page = 1) {
  const params = new URLSearchParams({universe});
  if (district) params.set("district", district);
  if (q?.trim()) params.set("q", q.trim());
  if (asOf) params.set("asOf", asOf);
  if (order) params.set("order", order);
  if (page > 1) params.set("page", String(page));
  return "/regions/complexes?" + params;
}

export function publishedDirectoryHref({universe, district, q, asOf}: DirectoryFilters) {
  const params = new URLSearchParams({view: "published"});
  if (district) params.set("district", district);
  if (q?.trim()) params.set("q", q.trim());
  if (asOf) params.set("asOf", asOf);
  if (universe === INTEGRATED_DIRECTORY_SCOPE) params.set("area", INTEGRATED_DIRECTORY_SCOPE);
  params.set("universe", universe === INTEGRATED_DIRECTORY_SCOPE ? "GWANGJU_ALL" : universe);
  return "/ranking?" + params;
}
