import type { SupabaseClient } from "@supabase/supabase-js";
import data from "./data/verified-localities.json";
import facts from "./data/verified-facts-search.json";
import withoutSales from "./data/verified-without-sales.json";
import { compactComplexName, matchesComplexNameQuery } from "./nameSearch";
import { districtSidoLabel, formatPublicLocation, parseDistrictIdentity, placeStem, resolveCanonicalSidoLabel, resolveSidoFromUniverseCode } from "./districtIdentity";
import { specialCityNames } from "./jeonnamGwangju";
import { districtMatchesSearchScope, getLegacyOperationalMacroRegionCodePrefix, searchDistrictKey } from "./regionAliasLegacyCompatibility";
import type { RegionAliasIndex } from "./regionAliasV1.types";
import type { DiscoveryCandidate } from "./types";

type District = [string, [number, string, ...string[]][]];
const districts = Object.entries(data as unknown as Record<string, District>);
function districtsWithFacts() {
  const merged = new Map(districts);
  for (const [code, [district, extra]] of Object.entries(facts as unknown as Record<string, District>)) {
    const byId = new Map((merged.get(code)?.[1] ?? []).map(row => [row[0], row]));
    for (const [id, locality, ...names] of extra) {
      const prior = byId.get(id);
      byId.set(id, prior ? [...prior, ...names] : [id, locality, ...names]);
    }
    merged.set(code, [district, [...byId.values()]]);
  }
  return [...merged.entries()];
}
const searchDistricts = districtsWithFacts();
const idsWithoutSales = new Set<number>(withoutSales);
const tokens = (value: string) => value.normalize("NFC").trim().split(/\s+/).filter(Boolean);
const directoryPlaces = searchDistricts.flatMap(([code, [district, rows]]) => {
  const districtWords = tokens(district);
  return Array.from(new Set(rows.map(row => row[1])), locality => ({
    code, locality, words: [...districtWords, ...tokens(locality)], districtDepth: districtWords.length,
  }));
});
const knownLocalities = new Set([
  ...searchDistricts.flatMap(([, [district]]) => tokens(district)),
  ...directoryPlaces.flatMap(place => place.words),
]);
const safeName = (name: string) => compactComplexName(name).replace(/아파트$/, "") || compactComplexName(name);
const like = (term: string) => "%" + term.replace(/[\\%_]/g, "\\$&") + "%";

export function integratedRegionLocations() {
  return searchDistricts.filter(([code]) => districtMatchesSearchScope(code,"12")).flatMap(([code,[district, rows]]) =>
    rows.map(([id,dong,name,...aliases]) => ({id:String(id),name,aliases,district,dong,
      board:districtMatchesSearchScope(code,"29") ? "GWANGJU_ALL" : "JEONNAM_ALL"})));
}

export function planDirectory(query: string, scope: string | null, original = query) {
  const words = tokens(query);
  if (!words.length || words.length > 8 || query.length > 100) return null;
  const qualifiers = words.filter(word => words.length > 1 && knownLocalities.has(word));
  const name = words.filter(word => !qualifiers.includes(word)).join(" ").replace(/아파트$/, "").trim();
  if (!name || (!qualifiers.length && name.length < 2)) return null;
  // A region alias can consume the dong when resolving its parent district.
  for (const word of tokens(original)) {
    if (!words.includes(word) && knownLocalities.has(word) && /[읍면동리]$/.test(word)) qualifiers.push(word);
  }
  return { name, scope, qualifiers };
}
type Plan = NonNullable<ReturnType<typeof planDirectory>> & { districtCodes?: ReadonlySet<string> };
export type DirectoryHit = { id: string; name: string; district: string; locality: string; trade: boolean; districtCode?: string };

function directoryLocation(hit: DirectoryHit) {
  return hit.districtCode
    ? formatPublicLocation({ cityName: districtSidoLabel(searchDistrictKey(hit.districtCode)), sigunguName: hit.district, legalDongName: hit.locality })
    : [hit.district, hit.locality].filter(Boolean).join(" ");
}

// Start from the same verified IDs as name search. A public ranking is not a directory of local complexes.
let directoryIndex: DirectoryHit[] | undefined;
export function verifiedDirectoryLocations(): readonly DirectoryHit[] {
  if (!directoryIndex) {
    const byId = new Map<string, DirectoryHit>();
    for (const [code, [district, rows]] of searchDistricts) {
      for (const [id, locality, name] of rows) {
        byId.set(String(id), {id: String(id), name, district, locality, districtCode: code, trade: !idsWithoutSales.has(id)});
      }
    }
    directoryIndex = [...byId.values()];
  }
  return directoryIndex;
}

export function fitsLocation(plan: Plan, district: string, locality: string) {
  const parts = tokens(district + " " + locality);
  return plan.qualifiers.every(word => parts.includes(word));
}

export function searchDirectory(plan: Plan, limit: number, literalTerms: readonly string[] = [], allowedPlaces?: ReadonlySet<string>, exactNameOnly = false, requireSale = literalTerms.length > 0): DirectoryHit[] {
  const hits: DirectoryHit[] = [];
  const exact = safeName(plan.name);
  for (const [code, [district, rows]] of searchDistricts) {
    if (plan.districtCodes && !plan.districtCodes.has(code)) continue;
    if (plan.scope && !districtMatchesSearchScope(code, plan.scope)) continue;
    for (const [id, locality, ...names] of rows) {
      const trade = !idsWithoutSales.has(id);
      if (requireSale && !trade) continue;
      if (allowedPlaces && !allowedPlaces.has(code + "/" + locality)) continue;
      if (plan.qualifiers.length && !fitsLocation(plan, district, locality)) continue;
      const name = names.find(n => (safeName(n) === exact || (!exactNameOnly && matchesComplexNameQuery(n, plan.name)))
        && literalTerms.every(term => compactComplexName(n).includes(term)));
      if (name) hits.push({ id: String(id), name, district, locality, trade, districtCode: code });
    }
  }
  return sortHits(hits, plan.name).slice(0, limit);
}

const placeVocabulary = new Set([...knownLocalities].flatMap(word => [word, placeStem(word)]).filter(Boolean));

export function searchVerifiedDirectory(query: string, scope: string | null, districtFilter = "", requireSale = true) {
  const words = [...new Set(tokens(query))];
  const empty = { hits: [] as DirectoryHit[], choices: [] as { label: string; query: string }[], localityMatch: false, ambiguousAddress: false };
  const fullName = words.join(" ").replace(/아파트$/, "").trim();
  if (!fullName || query.length > 100 || words.length > 8 || (words.length === 1 && fullName.length < 2)) return empty;
  const district = parseDistrictIdentity(districtFilter);
  if (districtFilter && !district) return empty;
  const allowedDistricts = district ? new Set(searchDistricts.filter(([code, [name]]) =>
    parseDistrictIdentity(name)?.sigungu === district.sigungu &&
    (!district.sido || resolveSidoFromUniverseCode("SGG_" + searchDistrictKey(code)) === district.sido)).map(([code]) => code)) : undefined;
  if (allowedDistricts?.size === 0) return empty;

  const address = new Map<string, string | null>();
  if (words.length > 1) for (const word of words) {
    const sido = resolveCanonicalSidoLabel(word);
    const province = specialCityNames.includes(word) ? "12" : sido && getLegacyOperationalMacroRegionCodePrefix(sido);
    if (province || placeVocabulary.has(word)) address.set(word, province || null);
  }
  const groups = new Map<string, { name: string; exact: boolean; places: Set<string> }>();
  const localityKeys = new Set<string>();
  const interpretations = new Map<string, string>();
  for (const place of address.size ? directoryPlaces : []) {
    if (allowedDistricts && !allowedDistricts.has(place.code)) continue;
    if (scope && !districtMatchesSearchScope(place.code, scope)) continue;
    const here = (part: string, word: string) => part === word || placeStem(part) === word;
    const applicable = [...address].filter(([word, province]) =>
      place.words.some(part => here(part, word)) || Boolean(province && districtMatchesSearchScope(place.code, province)));
    if (!applicable.length) continue;
    const removed = new Set(applicable.map(([word]) => word));
    const remaining = words.filter(word => !removed.has(word));
    // A place-shaped word may itself be the registered apartment name (e.g. 세종).
    const options = remaining.length ? [remaining] : words.map(word => [word]);
    for (const parts of options) {
      const name = parts.join(" ").replace(/아파트$/, "").trim();
      if (!name) continue;
      const exact = parts.some(word => address.get(word) || knownLocalities.has(word));
      const key = String(exact) + "/" + name;
      const group = groups.get(key) ?? { name, exact, places: new Set<string>() };
      const placeKey = place.code + "/" + place.locality;
      group.places.add(placeKey);
      groups.set(key, group);
      const used = applicable.filter(([word]) => !parts.includes(word));
      if (used.some(([word]) => place.words.slice(place.districtDepth).some(part => here(part, word)))) localityKeys.add(placeKey);
      let deepest = -1;
      place.words.forEach((part, index) => { if (used.some(([word]) => here(part, word))) deepest = index; });
      if (deepest >= 0) {
        const parent = searchDistrictKey(place.code);
        interpretations.set(placeKey, (deepest < place.districtDepth - 1 ? parent.slice(0, 2) : parent) + "/" + place.words.slice(0, deepest + 1).join(" "));
      } else if (used.some(([, province]) => province)) {
        interpretations.set(placeKey, "province/" + used.map(([, province]) => province).filter(Boolean).join("/"));
      }
    }
  }

  const byId = new Map<string, { hit: DirectoryHit; name: string; exact: boolean }>();
  function collect(name: string, exactOnly: boolean, places?: Set<string>) {
    for (const hit of searchDirectory({ name, scope, qualifiers: [], districtCodes: allowedDistricts }, Infinity, tokens(name).map(compactComplexName), places, exactOnly, requireSale)) {
      const exact = safeName(hit.name) === safeName(name);
      if (!byId.has(hit.id) || exact) byId.set(hit.id, { hit, name, exact });
    }
  }
  collect(fullName, [...address].some(([word, province]) => Boolean(province) || knownLocalities.has(word)));
  for (const group of groups.values()) collect(group.name, group.exact, group.places);
  const ordered = sortHits([...byId.values()].map(row => row.hit), fullName)
    .sort((a,b) => Number(byId.get(b.id)!.exact) - Number(byId.get(a.id)!.exact));
  const choices = new Map<string, string>();
  const matchedAreas = new Set<string>();
  let localityMatch = ordered.length > 0;
  for (const hit of ordered) {
    const placeKey = hit.districtCode + "/" + hit.locality;
    const label = directoryLocation(hit);
    choices.set(label, label + " " + byId.get(hit.id)!.name);
    const area = interpretations.get(placeKey);
    if (area) matchedAreas.add(area);
    if (!localityKeys.has(placeKey)) localityMatch = false;
  }
  return { hits: ordered, localityMatch, ambiguousAddress: matchedAreas.size > 1,
    choices: choices.size > 1 && choices.size <= 8 ? [...choices].map(([label, replacement]) => ({ label, query: replacement })) : [] };
}

// A failed ranked search can recover only a leading, unambiguous dong in the selected region.
export function searchFactsByLiteralAddress(query: string, scope: string | null, limit: number, salesSearch = false) {
  if (salesSearch) return searchVerifiedDirectory(query, scope).hits.slice(0, limit);
  const plan = planDirectory(query, scope);
  if (!plan) return [];
  if (plan.qualifiers.length) {
    const words = tokens(query);
    const locality = plan.qualifiers.at(-1)!;
    if (!scope || plan.qualifiers.length !== 1 || words[0] !== locality ||
        !/^[가-힣0-9·]+[읍면동리]$/.test(locality) || words.length < 2) return [];
    const places = new Set<string>();
    for (const [code, [district, rows]] of searchDistricts) {
      if (scope && !districtMatchesSearchScope(code, scope)) continue;
      for (const [, fullLocality] of rows) {
        if (tokens(fullLocality).includes(locality) && fitsLocation(plan, district, fullLocality)) {
          places.add(searchDistrictKey(code) + "/" + fullLocality);
        }
        if (places.size > 1) return [];
      }
    }
    if (!places.size) return [];
  }
  return searchDirectory(plan, limit, tokens(plan.name).map(compactComplexName));
}
export function sortHits(hits: DirectoryHit[], name: string) {
  const exact = safeName(name);
  return hits.sort((a,b) => Number(safeName(b.name) === exact) - Number(safeName(a.name) === exact)
    || a.name.length - b.name.length || a.district.localeCompare(b.district,"ko")
    || a.locality.localeCompare(b.locality,"ko") || Number(a.id)-Number(b.id));
}

// The live master also covers buildings without an accepted sale. Apply its region IDs
// and address qualifiers in the same query as the name, before limiting rows.
export async function searchRegionalMaster(db: Pick<SupabaseClient,"from">, index: RegionAliasIndex | null, plan: Plan): Promise<DirectoryHit[]> {
  if (!index || !plan.scope) return [];
  const allowed = new Map([...index.canonicalByCode.values()].filter(r => r.sourceRegionId &&
    r.regionLevel === "sigungu" && districtMatchesSearchScope(r.regionCode, plan.scope!))
    .map(r => [r.sourceRegionId!, r]));
  if (!allowed.size) return [];
  let request = db.from("apt_complex").select("complex_id,apt_name_ko,region_id,address_jibun")
    .in("region_id", [...allowed.keys()]).eq("is_active",true).is("merged_into_complex_id",null);
  for (const term of tokens(plan.name)) request = request.ilike("apt_name_ko",like(term));
  for (const term of plan.qualifiers) request = request.ilike("address_jibun",like(term));
  const result = await request.order("apt_name_ko").order("complex_id").limit(48);
  if (result.error) throw new Error("SCOPED_MASTER_LOOKUP_FAILED");
  const found: DirectoryHit[] = [];
  for (const row of result.data ?? []) {
    const region = allowed.get(String(row.region_id));
    const name = String(row.apt_name_ko ?? "").trim();
    const addr = tokens(String(row.address_jibun ?? ""));
    const district = region?.fullNameKo ?? "";
    const locality = addr.filter(s => /^[가-힣\d·.]+[읍면동리가]$/.test(s)).join(" ");
    if (!district || !name || !/^\d+$/.test(String(row.complex_id)) || !fitsLocation(plan,district,locality)) continue;
    found.push({ id:String(row.complex_id), name, district, locality, trade:false });
  }
  return found;
}

export function directoryCard(hit: DirectoryHit): DiscoveryCandidate {
  return {
    discoveryId: "observation-ready:" + hit.id, complexId:hit.id, displayName:hit.name,
    regionLabel:directoryLocation(hit), sigunguName:hit.district, umdName:hit.locality,
    discoveryStatus:"OBSERVATION_READY",
    evidenceFlags:{hasComplex:true,hasAlias:false,hasExternalId:false,hasRegionMap:false,hasAreaHousehold:false,
      hasTradeClean:hit.trade,hasMarketCap:false,hasEligibility:false,hasRank:false,hasDetail:false},
    warnings:[], copy:{badge:"단지 정보",message:"단지명과 위치가 확인된 단지예요.",
      helperText:"이 검색 결과에서는 단지명과 위치를 확인할 수 있어요."},
    disabledActions:{openRankedDetail:true,showMarketCap:true,showRank:true,showChart:true},
  };
}
