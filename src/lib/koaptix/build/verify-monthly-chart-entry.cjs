// Run in a fresh Node process during the web build. Exercise the actual page
// trees and chart route; substitute only the published board/anchor reads.
const assert = require("node:assert/strict");
const path = require("node:path");
const Module = require("node:module");
const { setup } = require("./monthly-chart-model.cjs");

async function verify(app) {
  const archive = require("./chart-publication-archive.cjs").prepare(app);
  const loadAppSource = Module.createRequire(path.join(app, "package.json"));
  const src = file => loadAppSource(path.join(app, "src", file));
  const reference = src("lib/koaptix/data/complex-history-reference-20261015.json");
  const updates = src("lib/koaptix/data/complex-reference-updates.json");
  const boards = src("lib/koaptix/data/published-peer-boards.json").boards;
  const anchors = {};
  const { route } = setup(app, anchors);
  let boardRow;
  const previousLoad = Module._load;
  Module._load = function (name, caller, ...rest) {
    if (name === "./queries" && caller?.filename === path.join(app, "src/lib/koaptix/publicPageData.ts")) {
      return { getLatestRankBoard: async (code, _limit, filter) => (
        boardRow?.universe_code === code && String(boardRow.complex_id) === filter.complexId ? [boardRow] : []
      ) };
    }
    return previousLoad.call(this, name, caller, ...rest);
  };

  const { getLocalComplexFacts, getFactsRankForPublication, getPublishedFactsRank } = src("lib/koaptix/complexFacts.server.ts");
  const { verifiedDirectoryLocations } = src("lib/koaptix/scopedDirectory.server.ts");
  const { resolveSidoFromUniverseCode } = src("lib/koaptix/districtIdentity.ts");
  const { searchDistrictKey } = src("lib/koaptix/regionAliasLegacyCompatibility.ts");
  const { hasMonthlyReference } = src("lib/koaptix/scopedReferenceChart.ts");
  const component = src("components/home/ScopedMonthlyReferenceChart.tsx").ScopedMonthlyReferenceChart;
  const factsPage = src("app/complex/[id]/facts/page.tsx").default;
  const sharePage = src("app/complex/[id]/page.tsx").default;
  const directory = verifiedDirectoryLocations();
  const regionOf = hit => resolveSidoFromUniverseCode("SGG_" + searchDistrictKey(hit.districtCode));
  // Choose fixtures from the inputs, independently of the eligibility code
  // under test. A newly admitted complex needs no hand-maintained test ID.
  const example = directory.find(hit => hit.districtCode && reference.series[hit.id]?.filter(Number.isSafeInteger).length > 1 &&
    boards[regionOf(hit)]?.rows.some(row => String(row[0]) === hit.id) && getLocalComplexFacts(hit.id)?.households);
  const empty = directory.find(hit => hit.districtCode && !reference.series[hit.id] && !updates.complexes[hit.id] &&
    getLocalComplexFacts(hit.id)?.households);
  assert(example && empty, "Missing positive or no-history directory fixture");
  const { id, name } = example;
  const region = regionOf(example);
  const wrongRegion = Object.keys(boards).find(key => key !== region);
  assert(wrongRegion);
  const source = reference.source;
  const amount = reference.series[id].at(-1);
  const anchor = { snapshotDate: source.snapshotDate, generationId: source.generationId,
    publicationVersion: source.publicationVersion, marketCapKrw: amount };
  anchors[id] = anchor;

  function entries(node) {
    if (Array.isArray(node)) return node.flatMap(entries);
    if (!node?.props) return [];
    if (node.type === component) return [node.props.complexId];
    return entries(node.props.children);
  }
  async function assertEntry(page, complexId, universe, expected) {
    const tree = await page({ params: Promise.resolve({ id: complexId }), searchParams: Promise.resolve({ universe }) });
    assert.deepEqual(entries(tree), expected ? [complexId] : [], complexId + " chart entry scope " + universe);
  }
  async function history(complexId, mode = "monthly") {
    const query = new URLSearchParams({ complexId, mode, range: "since-base", source: "reference", fallback: "none" });
    const response = await route(new Request("https://build.invalid/api/complex-history?" + query));
    const result = await response.json();
    assert.equal(response.status, 200, JSON.stringify(result.error));
    assert.equal(result.data.series[0].complexId, complexId);
    return result.data.series[0].range;
  }

  await assertEntry(factsPage, id, undefined, true);
  await assertEntry(sharePage, id, "KOREA_ALL", true);
  await assertEntry(sharePage, id, region, true);
  await assertEntry(sharePage, id, wrongRegion, false);
  await assertEntry(sharePage, id, "UNKNOWN_TEST_SCOPE", false);
  await assertEntry(factsPage, empty.id, undefined, false);
  await assertEntry(sharePage, empty.id, "KOREA_ALL", false);
  const [publishedId, rank] = boards[region].rows.find(row => String(row[0]) === id);
  boardRow = { complex_id: publishedId, apt_name_ko: name, rank_all: rank, market_cap_krw: amount,
    universe_code: region, snapshot_date: boards[region].asOf, published_at: "2026-10-15T00:22:12.07608+00:00" };
  await assertEntry(sharePage, id, region, true);

  assert(hasMonthlyReference(await history(id)), "A current verified chart must be openable");
  assert(!hasMonthlyReference(await history(empty.id)), "An empty history cannot open a valuation chart");
  assert.equal((await history(id, "weekly")).reviewedNationalAnchor, undefined);
  for (const invalid of [undefined, { ...anchor, publicationVersion: anchor.publicationVersion + 1 },
    { ...anchor, marketCapKrw: amount + 1 }]) {
    anchors[id] = invalid;
    assert(!hasMonthlyReference(await history(id)), "Unverified publication exposed a valuation chart");
  }
  const fixtureDay = new Date(Math.max(Date.parse("2026-12-05"), Date.parse(archive.publishedAt)+86400000, Date.parse(archive.snapshotDate)+86400000));
  const newRankDate = fixtureDay.toISOString().slice(0,10), publishedAt = newRankDate+"T16:00:00Z";
  const successor = { generationId: "7197dbcb-6da9-47c2-9d72-a3fabbbb1234", publicationVersion: archive.publicationVersion+1,
    publicationEventId: "baa0520d-b323-49a7-82c1-276412ab1234", publishedAt, snapshotDate: newRankDate, marketCapKrw: amount+1 };
  anchors[id] = successor;
  const prior = await history(id);
  assert(hasMonthlyReference(prior));
  assert.deepEqual(prior.reviewedNationalAnchor, anchor, "Historical chart must use its original published amount and date");
  assert.equal((await history(id,"weekly")).reviewedNationalAnchor.snapshotDate, archive.snapshotDate);
  assert(!prior.valuationHistory.points.some(point => point.snapshotDate === newRankDate), "No invented date from the rank");
  anchors[id] = { ...successor, marketCapKrw: null };
  assert(!hasMonthlyReference(await history(id)), "Withdrawn current value cannot admit the historical chart");
  anchors[id] = { ...successor, snapshotDate:archive.snapshotDate };
  assert(!hasMonthlyReference(await history(id)), "Conflicting republication of the original date requires a new review");
  const nextRow = {...boardRow, universe_code:"KOREA_ALL", surface_code:"UNIVERSE_SERVICE", generation_id:successor.generationId,
    publication_version:successor.publicationVersion, publication_event_id:successor.publicationEventId, published_at:publishedAt,
    snapshot_date:newRankDate, rank_all:7, market_cap_krw:amount+1};
  const rankRecord = getFactsRankForPublication(id, {status:"ready",row:nextRow});
  assert.equal(rankRecord.rank,7);
  assert.equal(rankRecord.snapshotDate,newRankDate);
  assert.equal(rankRecord.publishedOn,new Date(Date.parse(publishedAt)+9*3600000).toISOString().slice(0,10));
  assert.equal(rankRecord.publishedKrw,amount+1);
  const rollbackDate = new Date(Date.parse(archive.snapshotDate)-86400000).toISOString().slice(0,10);
  const rollback = getFactsRankForPublication(id,{status:"ready",row:{...nextRow,snapshot_date:rollbackDate}});
  assert.equal(rollback.snapshotDate,rollbackDate,"Facts must follow a validated rollback to an earlier snapshot");
  assert.deepEqual(getFactsRankForPublication(id,{status:"unavailable",row:null}),getPublishedFactsRank(id));
  assert.throws(() => getFactsRankForPublication(id,{status:"ready",row:{...nextRow,universe_code:region}}));
  boardRow = nextRow;
  const facts = await factsPage({params:Promise.resolve({id}),searchParams:Promise.resolve({})});
  function rankedCards(node) {
    if (Array.isArray(node)) return node.flatMap(rankedCards);
    if (!node?.props) return [];
    return node.props.ranking ? [node.props.ranking] : rankedCards(node.props.children);
  }
  assert(rankedCards(facts).some(record=>record.rank===7 && record.snapshotDate===newRankDate));
  console.log("Verified monthly chart entry on facts and published/unlisted shares, region boundaries and current publication.");
}

verify(path.resolve(process.argv[2] || process.cwd())).catch(error => {
  console.error(error);
  process.exitCode = 1;
});
