import assert from "node:assert/strict";
import test from "node:test";
import { exactName, orderSearchResults, top100Href, type Top100Match } from "../src/lib/koaptix/searchResults";
import type { DiscoveryCandidate, RankingItem } from "../src/lib/koaptix/types";

import {
  DISCOVERY_REGION_FALLBACK_CANDIDATE_CAP,
  dedupeDiscoveryByComplexId,
  getMissingDiscoveryRegionComplexIds,
  isDiscoveryOnlyEligible,
  mergeDiscoveryRegionEvidence,
  normalizeBoundedDiscoveryComplexIds,
  type DiscoveryRegionEvidence,
} from "../src/lib/koaptix/discoverySearch";

function evidence(
  complexId: string,
  source: DiscoveryRegionEvidence["source"],
  regionCode = "11140",
): DiscoveryRegionEvidence {
  return {
    complexId,
    regionCode,
    lawdCode: regionCode,
    sggCode: regionCode,
    sigunguName: "중구",
    umdName: source === "REGION_MAP" ? "신당동" : null,
    qualifiedRegionName: "서울특별시 중구",
    source,
  };
}

test("bounded ID normalization preserves order, dedupes, and caps at 48", () => {
  const values = ["1", "1", "bad", ...Array.from({ length: 60 }, (_, i) => i + 2)];
  const normalized = normalizeBoundedDiscoveryComplexIds(values);
  assert.equal(normalized.length, DISCOVERY_REGION_FALLBACK_CANDIDATE_CAP);
  assert.deepEqual(normalized.slice(0, 4), ["1", "2", "3", "4"]);
  assert.equal(normalized.at(-1), "48");
});

test("missing IDs exclude map-covered candidates without reordering", () => {
  assert.deepEqual(
    getMissingDiscoveryRegionComplexIds(
      ["168804", "168810", "168815", "168776"],
      [evidence("168810", "REGION_MAP"), evidence("168776", "REGION_MAP")],
    ),
    ["168804", "168815"],
  );
});

test("map evidence always wins over fallback, including disagreement", () => {
  const resolved = mergeDiscoveryRegionEvidence(
    ["1", "2"],
    [evidence("1", "REGION_MAP", "11140")],
    [
      evidence("1", "APT_COMPLEX_REGION_FALLBACK", "26440"),
      evidence("2", "APT_COMPLEX_REGION_FALLBACK", "41800"),
    ],
  );
  assert.equal(resolved.get("1")?.source, "REGION_MAP");
  assert.equal(resolved.get("1")?.regionCode, "11140");
  assert.equal(resolved.get("2")?.source, "APT_COMPLEX_REGION_FALLBACK");
});

test("malformed fallback evidence is never admitted", () => {
  const malformed = evidence("1", "APT_COMPLEX_REGION_FALLBACK", "invalid");
  assert.equal(
    mergeDiscoveryRegionEvidence(["1"], [], [malformed]).has("1"),
    false,
  );
});

test("rank, latest-board, and detail evidence all exclude discovery", () => {
  assert.equal(isDiscoveryOnlyEligible("1", new Set(["1"]), new Set(), new Set()), false);
  assert.equal(isDiscoveryOnlyEligible("1", new Set(), new Set(["1"]), new Set()), false);
  assert.equal(isDiscoveryOnlyEligible("1", new Set(), new Set(), new Set(["1"])), false);
  assert.equal(isDiscoveryOnlyEligible("1", new Set(), new Set(), new Set()), true);
});

test("stable discovery dedupe preserves first row and ranked precedence", () => {
  const rows = [
    { complexId: "1", source: "map" },
    { complexId: "1", source: "fallback" },
    { complexId: "2", source: "fallback" },
  ];
  assert.deepEqual(dedupeDiscoveryByComplexId(rows, new Set(["2"])), [rows[0]]);
});

const eunma: Top100Match = {
  complexId: "4714", name: "은마", location: "강남구 대치동", rank: 10, officialRank: null, asOf: "2026-12-15",
};

test("exact names precede substrings across sources, without turning estimates into ranked cards", () => {
  const included = { complexId: "2", name: "다은마을" } as RankingItem;
  const same = { complexId: "4714", displayName: "은마" } as DiscoveryCandidate;
  const other = { complexId: "3", displayName: "은마아파트" } as DiscoveryCandidate;
  const ordered = orderSearchResults("은마", [included], [same, other], [eunma], eunma.asOf);
  assert.deepEqual(ordered.top, [eunma]);
  assert.deepEqual(ordered.exactCandidates, [other]);
  assert.deepEqual(ordered.rankedItems, [included]);
  assert.deepEqual(ordered.exactRanked, []);
  assert.deepEqual(ordered.remaining, []);
  assert.equal(exactName("다은마을", "은마"), false);
  assert.equal(exactName("DMC래미안e편한세상", "dmc 래미안 E편한세상"), true);
});

test("an exact official match keeps its existing path and wins before truncation", () => {
  const ranked = { complexId: "4714", name: "은마", rank: 1, universeCode: "KOREA_ALL" } as RankingItem;
  const many = Array.from({length: 8}, (_,i) => ({complexId: String(i+5), name:"다은마을"} as RankingItem));
  const ordered = orderSearchResults("은마", [...many, ranked], [], [{...eunma, officialRank:1}], eunma.asOf);
  assert.deepEqual(ordered.exactRanked, [ranked]);
  assert.equal(ordered.rankedItems.length, 4);
  assert.deepEqual(ordered.top, []);
  assert.equal(orderSearchResults("은마", [...many, ranked], [], undefined, null).exactRanked[0], ranked);
});

test("stale and invalid top 100 links are hidden, nonnumeric sites open the dedicated detail", () => {
  assert.deepEqual(orderSearchResults("은마", [], [], [eunma], "2026-12-08").top, []);
  assert.deepEqual(orderSearchResults("은마", [], [], [{...eunma, complexId:"../x"}], eunma.asOf).top, []);
  assert.equal(top100Href("5317"), "/complex/5317");
  assert.equal(top100Href("U0006"), "/ranking/top100?site=U0006");
  assert.equal(top100Href("K-A123"), "/ranking/top100?site=K-A123");
});
