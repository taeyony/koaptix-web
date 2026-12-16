const test = require("node:test");
const assert = require("node:assert/strict");
const ts = require("typescript");
const edition = require("../src/lib/koaptix/data/dong-edition.json");
const api = {};
const src = require("node:fs").readFileSync(require("node:path").join(__dirname,"../src/lib/koaptix/dong.server.ts"),"utf8");
require("node:vm").runInNewContext(ts.transpileModule(src,{compilerOptions:{
  module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,
}}).outputText,{exports:api,require:id => id.endsWith(".json") ? {default:edition} : {}});

test("town comparisons require all four fields on the live publication", () => {
  const p = edition.publication;
  const live = {snapshot_date:p.date,generation_id:p.generation,publication_version:p.version,publication_event_id:p.event};
  assert.equal(api.currentTowns(live),edition);
  for (const k of Object.keys(live)) assert.equal(api.currentTowns({...live,[k]:null}),null);
  assert.equal(api.currentTowns(null),null);
});
test("a single known amount or an unpriced larger complex suppresses the leader label", () => {
  const board = {rows:[["a","A",4,0,"별도 추정"],["b","B",3,1,"공식"],["c","C",2,2,"공식"]],held:1,officialHeld:0,reasons:["확인 중인 단지"],officialReasons:[]};
  const all = api.compareTown(board);
  const official = api.compareTown(board,true);
  assert.equal(api.rankText("서동",all,0),"서동 선두 표시 보류 · 3곳 중");
  assert.equal(api.rankText("서동",official,0),"서동 1위 · 2곳 중");
  assert.equal(official.rows[0][0],"b");
  assert.equal(api.rankText("서동",api.compareTown({...board,rows:[board.rows[0]]}),0),"이 동에서 금액이 확인된 유일한 단지");
});
test("district identity, disjoint memberships, descending exact amounts and official separation", () => {
  const seen = new Set(), towns = new Set(), ranks = new Set();
  for (const [s,,list] of edition.districts) for (const [g] of list) {
    assert.equal(g.slice(0,5),s); assert(!towns.has(g)); towns.add(g);
  }
  for (const [g,board] of Object.entries(edition.boards)) {
    assert(towns.has(g));
    let last = Infinity;
    for (const [id,,won,rank,source] of board.rows) {
      assert(!seen.has(id)); seen.add(id);
      assert(Number.isSafeInteger(won) && won > 0 && won <= last); last = won;
      assert.equal(rank > 0, source === "공식");
      if (rank) { assert(!ranks.has(rank)); ranks.add(rank); }
    }
  }
  assert(ranks.size > 0 && Math.max(...ranks) === ranks.size);
});

test("held towns show all blockers and only order within known amounts, separately per mode", () => {
  for (const board of Object.values(edition.boards)) for (const official of [false,true]) {
    const b = api.compareTown(board, official);
    assert.equal(b.reasons.length,b.held);
    assert(b.reasons.every(s=>s.trim()));
    if (!b.held) continue;
    assert.match(api.rankText("동",b,0),/선두 표시 보류/);
    for (let i=1;i<b.rows.length;i++)
      assert.equal(api.rankText("동",b,i),"동 · 금액이 확인된 "+b.rows.length+"곳 중 "+(i+1)+"번째");
  }
});
