import type { SupabaseClient } from "@supabase/supabase-js";
import { requireUniformUniverseServicePublication } from "./currentness";
import type { DbLatestRankBoardRow } from "./types";
import { getComplexNameAbbreviationParts, getComplexNameSearchTerms, matchesComplexNameQuery } from "./nameSearch";
import type { CanonicalRegionInput } from "./regionAliasV1.types";

const VIEW = "v_koaptix_latest_board_read_model_published";
const CANDIDATE_LIMIT = 48;
const RESULT_LIMIT = 80;
const SELECT = "*";

export type PublishedNameSearchRow = DbLatestRankBoardRow & { searchText?: string };

export function regionalPublishedNameQuery(region: CanonicalRegionInput, residual: string) {
  const full = region.fullNameKo.trim();
  const prefix = region.parentFullNameKo?.trim();
  const district = prefix && full.startsWith(prefix + " ") ? full.slice(prefix.length + 1) : full;
  const words = residual.trim().split(/\s+/u);
  const locality = words.length > 1 && /^[가-힣0-9]+(?:동|읍|면|리|가)$/u.test(words[0]) ? words.shift() : undefined;
  return { districts: [...new Set([full, district])], locality, name: words.join(" ") };
}

type BoardLocation = { districts: readonly string[]; locality?: string };

function likePattern(value: string) {
  return `%${value.replace(/[\\%_]/g, "\\$&")}%`;
}

/** Names and existing aliases select IDs; only the public board supplies values. */
export async function loadPublishedNameMatches(
  supabase: Pick<SupabaseClient, "from">,
  query: string,
  universeCodes: readonly string[],
  location?: BoardLocation,
  scopedIds: readonly string[] = [],
  locality?: string,
): Promise<PublishedNameSearchRow[]> {
  const terms = getComplexNameSearchTerms(query);
  const codes = [...new Set(universeCodes)];
  if (!terms.length || !codes.length || codes.length > 18) return [];
  const board = () => {
    const rows = supabase.from(VIEW).select(SELECT)
      .eq("surface_code", "UNIVERSE_SERVICE").in("universe_code", codes)
      .gte("rank_all", 1).lte("rank_all", 1000).order("rank_all", { ascending: true });
    if (location) rows.in("sigungu_name", location.districts);
    if (location?.locality) rows.eq("legal_dong_name", location.locality);
    return rows;
  };
  const regionalBoard = () => locality && !location?.locality ? board().eq("legal_dong_name", locality) : board();
  let [direct, names, aliases] = await Promise.all([
    terms.reduce((builder, term) => builder.ilike("apt_name_ko", likePattern(term)), regionalBoard()).limit(RESULT_LIMIT),
    terms.reduce((builder, term) => builder.ilike("apt_name_norm", likePattern(term)),
      supabase.from("apt_complex").select("complex_id,apt_name_ko"))
      .order("complex_id", { ascending: true }).limit(CANDIDATE_LIMIT),
    terms.reduce((builder, term) => builder.ilike("alias_name_norm", likePattern(term)),
      supabase.from("complex_name_alias").select("complex_id,alias_name"))
      .order("complex_id", { ascending: true }).limit(CANDIDATE_LIMIT),
  ]);
  if (direct.error || names.error || aliases.error) throw new Error("Published name search lookup failed");
  const abbreviationParts = getComplexNameAbbreviationParts(query);
  if (!direct.data?.length && !names.data?.length && !aliases.data?.length && abbreviationParts.length) {
    const pattern = `%${abbreviationParts.join("%")}%`;
    [direct, names, aliases] = await Promise.all([
      regionalBoard().ilike("apt_name_ko", pattern).limit(RESULT_LIMIT),
      supabase.from("apt_complex").select("complex_id,apt_name_ko").ilike("apt_name_norm", pattern)
        .order("complex_id", { ascending: true }).limit(CANDIDATE_LIMIT),
      supabase.from("complex_name_alias").select("complex_id,alias_name").ilike("alias_name_norm", pattern)
        .order("complex_id", { ascending: true }).limit(CANDIDATE_LIMIT),
    ]);
    if (direct.error || names.error || aliases.error) throw new Error("Published abbreviated name search lookup failed");
  }
  const matchedNames = new Map<string, Set<string>>();
  for (const row of [...(names.data ?? []), ...(aliases.data ?? [])]) {
    const id = String(row.complex_id ?? "");
    const name = String(("apt_name_ko" in row ? row.apt_name_ko : row.alias_name) ?? "");
    if (!/^[1-9]\d*$/.test(id) || !matchesComplexNameQuery(name, query)) continue;
    if (!matchedNames.has(id) && matchedNames.size >= CANDIDATE_LIMIT) continue;
    const values = matchedNames.get(id) ?? new Set<string>();
    values.add(name);
    matchedNames.set(id, values);
  }
  const ids = [...new Set([...scopedIds, ...matchedNames.keys()])];
  const byId = ids.length ? await board().in("complex_id", ids).limit(RESULT_LIMIT) : { data: [], error: null };
  if (byId.error) throw new Error("Published alias search lookup failed");
  const result = new Map<string, PublishedNameSearchRow>();
  for (const raw of [...(direct.data ?? []), ...(byId.data ?? [])] as DbLatestRankBoardRow[]) {
    const id = String(raw.complex_id ?? "");
    if (!codes.includes(raw.universe_code) || !/^[1-9]\d*$/.test(id)
      || !Number.isInteger(raw.rank_all) || Number(raw.rank_all) < 1 || Number(raw.rank_all) > 1000
      || !Number.isSafeInteger(Number(raw.market_cap_krw)) || Number(raw.market_cap_krw) <= 0
      || (!matchesComplexNameQuery(raw.apt_name_ko, query) && !matchedNames.has(id) && !scopedIds.includes(id))) {
      throw new Error("Invalid published name search result");
    }
    const key = `${raw.universe_code}:${id}`;
    const previous = result.get(key);
    if (previous && JSON.stringify(previous) !== JSON.stringify({ ...raw, searchText: [...(matchedNames.get(id) ?? [])].join(" ") })) {
      throw new Error("Conflicting published name search result");
    }
    result.set(key, { ...raw, searchText: [...(matchedNames.get(id) ?? [])].join(" ") });
  }
  // Each universe retains its own observed date; publication identity must be
  // uniform within each board, and the route checks the selected publication.
  for (const code of codes) {
    const rows = [...result.values()].filter(row => row.universe_code === code);
    if (rows.length) requireUniformUniverseServicePublication(rows, code);
  }
  return [...result.values()];
}
