import type { getCurrentDirectory } from "./currentDirectory.server";
import { districtSidoLabel, parseDistrictIdentity, placeStem, resolveCanonicalSidoLabel } from "./districtIdentity";
import { directoryReferenceCap, referenceDates } from "./directoryReferenceCaps.server";
import { districtMatchesSearchScope, getLegacyOperationalMacroRegionCodePrefix, searchDistrictKey } from "./regionAliasLegacyCompatibility";
import { directoryDateLabel, INTEGRATED_DIRECTORY_SCOPE, valuationSubtotalKrw, type DirectoryFilters } from "./regionComplexDirectory";
import { searchVerifiedDirectory, verifiedDirectoryLocations, type DirectoryHit } from "./scopedDirectory.server";
import { DEFAULT_UNIVERSE_CODE, getUniverseLabel } from "./universes";
import { SPECIAL_CITY, specialCityNames } from "./jeonnamGwangju";
import publishedOnly from "./data/directory-published-only.json";
import { matchesComplexNameQuery } from "./nameSearch";
import { exactName, top100Href } from "./searchResults";
import { searchTop100 } from "./top100Search.server";
import { regionalSubtotals } from "./regionalSubtotals.server";

const pageSize = 30;
const compareKorean = new Intl.Collator("ko", {numeric:true});
type BrowseHit = DirectoryHit & {currentOnly?: boolean; publication?:{universe:string;date:string}};
let index: BrowseHit[] | undefined;
function compareHits(a: BrowseHit, b: BrowseHit) {
  return Number(/^\(?\d+[-번]/.test(a.name)) - Number(/^\(?\d+[-번]/.test(b.name)) || compareKorean.compare(a.name,b.name) || Number(a.id)-Number(b.id);
}
function indexedComplexes(): BrowseHit[] {
  if (index) return index;
  const named = verifiedDirectoryLocations();
  const seen = new Set(named.map(row=>row.id));
  const extra: BrowseHit[] = [];
  for (const row of publishedOnly) {
    if (seen.has(row.id)) continue;
    seen.add(row.id);
    extra.push({id:row.id,name:row.name,district:row.district,locality:row.dong,districtCode:row.sgg ?? undefined,
      trade:false,publication:{universe:row.code,date:row.date}});
  }
  index = [...named,...extra].sort(compareHits);
  return index;
}
function districtLabel(hit: BrowseHit) {
  const region = hit.districtCode ? districtSidoLabel(searchDistrictKey(hit.districtCode)) :
    hit.publication ? getUniverseLabel(hit.publication.universe).replace(/\s*전체$/,"") : "";
  if (region.startsWith("세종") && hit.district.startsWith("세종")) return "세종특별자치시";
  return [region,hit.district].filter(Boolean).join(" ");
}

export function browseRegionComplexes(filters: DirectoryFilters, page: number, current?: Awaited<ReturnType<typeof getCurrentDirectory>>) {
  const {universe, q = "", district = "", asOf = ""} = filters;
  const currentPrices = new Map(current?.rows.map(r => [r.id, r.krw]));
  const national = universe === DEFAULT_UNIVERSE_CODE;
  const integrated = universe === INTEGRATED_DIRECTORY_SCOPE;
  const sgg = /^SGG_(\d{5})$/.exec(universe)?.[1];
  const scope = integrated ? "12" : sgg ?? getLegacyOperationalMacroRegionCodePrefix(universe);
  // Show the newest verified reference first; use a historical publication only when no reference is present.
  const subtotals = new Map(regionalSubtotals().map(row => [row.id, row]));
  const dates = [...new Set([...referenceDates(), ...Array.from(subtotals.values(), row => row.date)])]
    .sort((a,b) => Number(a.startsWith("published:")) - Number(b.startsWith("published:")) || b.localeCompare(a));
  if ((!national && typeof scope !== "string") || (asOf && !dates.includes(asOf)) || q.length > 100 || district.length > 80) return null;
  const indexed = indexedComplexes();
  const known = new Set(indexed.map(hit => hit.id));
  const newMembers: BrowseHit[] = (current?.rows ?? []).filter(row => !known.has(row.id)).map(row => ({
    id: row.id, name: row.name, district: row.district, districtCode: row.districtCode,
    locality: row.dong, trade: false, currentOnly: true,
  }));
  const members = newMembers.length ? [...indexed, ...newMembers].sort(compareHits) : indexed;
  const scoped = members.filter(hit => {
    if (national) return true;
    if (hit.publication && !sgg) return integrated
      ? ["GWANGJU_ALL","JEONNAM_ALL"].includes(hit.publication.universe) : hit.publication.universe === universe;
    return Boolean(hit.districtCode && districtMatchesSearchScope(hit.districtCode,scope!));
  });
  // A province board proves its own scope. Drilling into a district additionally needs its code.
  const districts = [...new Set(scoped.filter(hit=>hit.districtCode).map(districtLabel))].sort(compareKorean.compare);
  const normalizedDistrict = ["세종 세종시","세종 세종특별자치시","세종시"].includes(district) ? "세종특별자치시" : district;
  const matches = districts.filter(name => name === normalizedDistrict || parseDistrictIdentity(name)?.sigungu === district);
  const activeDistrict = matches.length === 1 ? matches[0] : district;
  const local = district ? scoped.filter(hit => hit.districtCode && matches.length === 1 && districtLabel(hit) === activeDistrict) : scoped;
  const query = q.trim();
  const topMatches = new Map((asOf || !query || (district && matches.length !== 1) ? [] :
    searchTop100(current?.edition, query, scope, activeDistrict)).map(hit => [hit.complexId, hit]));
  const searchIds = query ? new Set(searchVerifiedDirectory(query,scope,activeDistrict,false).hits.map(hit => hit.id)) : null;
  const terms = query.toLowerCase().normalize("NFC").split(/\s+/);
  const placeTerms = terms.map(word => {
    const province = resolveCanonicalSidoLabel(word);
    const prefix = specialCityNames.includes(word) ? "12" : province && getLegacyOperationalMacroRegionCodePrefix(province);
    return {word, province, prefix};
  });
  const found = !searchIds ? local : local.filter(hit => {
    if (topMatches.has(hit.id) || searchIds.has(hit.id) || exactName(hit.name, query)) return true;
    const places = (districtLabel(hit) + " " + hit.locality).split(/\s+/);
    const nameTerms = placeTerms.filter(({word, province, prefix}) => {
      if (places.some(place => place === word || placeStem(place) === word)) return false;
      if (prefix && hit.districtCode && districtMatchesSearchScope(hit.districtCode, prefix)) return false;
      if (province && hit.publication?.universe === province) return false;
      if (prefix === "12" && hit.publication && ["GWANGJU_ALL","JEONNAM_ALL"].includes(hit.publication.universe)) return false;
      return true;
    }).map(term => term.word);
    if (!nameTerms.length) return true;
    return Boolean((hit.publication || hit.currentOnly) && matchesComplexNameQuery(hit.name, nameTerms.join(" ")));
  });

  // An estimate-only site can be absent from both the sales directory and the official board.
  for (const row of topMatches.values()) {
    if (!found.some(hit => hit.id === row.complexId)) {
      found.push({id:row.complexId, name:row.name, district:row.location, locality:"", trade:false});
    }
  }
  // Latest mode compares the newest dated amount for each site; a selected date is strictly historical.
  const byAmount = filters.order === "amount";
  const lookUpDates = byAmount ? [...dates].sort((a,b) => directoryDateLabel(b).date.localeCompare(directoryDateLabel(a).date)) : dates;
  const valuation = (id: string) => {
    const currentAmount = currentPrices.get(id);
    if (!asOf && currentAmount !== undefined && current) return { dateKey: "current:" + current.date, amount: currentAmount, partial: undefined };
    const dateKey = asOf || lookUpDates.find(day => directoryReferenceCap(id,day) !== null);
    const amount = dateKey ? directoryReferenceCap(id,dateKey) : null;
    const partial = subtotals.get(id);
    if (partial && (!asOf || partial.date === asOf) &&
        (amount === null || (byAmount && dateKey && partial.date > directoryDateLabel(dateKey).date))) {
      return { dateKey:partial.date, amount:null, partial };
    }
    return { dateKey, amount, partial:undefined };
  };
  const amounts = new Map<string, number>();
  let partialCount = 0;
  if (byAmount || asOf) {
    for (const hit of found) {
      const {amount, partial} = valuation(hit.id);
      if (amount !== null) amounts.set(hit.id,amount);
      else if (byAmount && partial) {
        amounts.set(hit.id, valuationSubtotalKrw(partial));
        partialCount++;
      }
    }
  }
  const ordered = byAmount || asOf ? [...found].sort((a,b) => (amounts.get(b.id) ?? -1) - (amounts.get(a.id) ?? -1)) : found;
  if (query && !asOf) {
    const relevance = (hit: BrowseHit) => topMatches.has(hit.id) ? 2 : Number(exactName(hit.name, query));
    ordered.sort((a,b) => relevance(b) - relevance(a));
  }
  const pages = Math.max(1,Math.ceil(found.length / pageSize));
  const selectedPage = Number.isSafeInteger(page) ? Math.max(1,Math.min(page,pages)) : 1;
  const offset = (selectedPage - 1) * pageSize;
  const rows = ordered.slice(offset,offset+pageSize).map(hit => {
    const { dateKey, amount, partial } = valuation(hit.id);
    const publication = hit.publication;
    const top = topMatches.get(hit.id);
    const href = top ? top100Href(hit.id) : currentPrices.has(hit.id) ? "/complex/" + hit.id : publication ? "/ranking?" + new URLSearchParams({universe:publication.universe,complexId:hit.id}) : "/complex/"+hit.id+"/facts";
    return {id:hit.id, top, name:top?.name ?? hit.name, location:top?.location ?? [districtLabel(hit),hit.locality].filter(Boolean).join(" "), ...(dateKey ? directoryDateLabel(dateKey) : {}), amount, href,
      partial, publishedDate:currentPrices.has(hit.id) || top ? undefined : publication?.date};
  });
  const label = integrated ? SPECIAL_CITY : sgg && scoped.length ? districtLabel(scoped[0]) : getUniverseLabel(universe);
  const publicationOnlyCount=scoped.filter(hit=>hit.publication || hit.currentOnly).length;
  return {label, dates, districts, activeDistrict, scopedCount:scoped.length, searchIndexCount:scoped.length-publicationOnlyCount, publicationOnlyCount, foundCount:found.length,
    pricedCount:amounts.size, partialCount, page:selectedPage, pages, rows};
}
