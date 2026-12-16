const assert = require("node:assert/strict");
const test = require("node:test");
const ts = require("typescript");
const source = require("node:fs").readFileSync(require("node:path").join(__dirname, "../src/lib/koaptix/publicationTotals.ts"), "utf8");
const api = {};
require("node:vm").runInNewContext(ts.transpileModule(source, { compilerOptions: {
  module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
} }).outputText, {exports: api, AbortSignal});
const board = { generation_id: "test", publication_version: 6, publication_event_id: "test-event",
  snapshot_date: "2026-12-15", universe_code: "KOREA_ALL" };
const amount = 1_234_567_890_123n;
const size = 8729;

async function simulate(bad, noCount = false) {
  const calls = new Map();
  const db = { from(view) {
    const q = {
      select() { return q; },
      match(fields) { assert.deepEqual({...fields}, board); return q; },
      eq(field, val) { assert.equal(field, "surface_code"); assert.equal(val, "GLOBAL_LATEST"); return q; },
      order(key) { assert.equal(key, "complex_id"); return q; },
      range(start, end) { assert.equal(end, start + 999); q.start = start; return q; },
      abortSignal() { return q; },
      maybeSingle() {
        assert.equal(view, "v_koaptix_latest_board_publication_currentness");
        return { data: noCount ? null : {row_count: size} };
      },
      then(resolve, reject) {
        const start = q.start;
        const n = (calls.get(start) || 0) + 1;
        calls.set(start, n);
        const data = Array.from({length: Math.min(size-start, 1000)}, (_, i) => ({
          complex_id: start + i + 1, amount: String(amount),
        }));
        const issue = bad(start, n);
        if (issue === "network") return reject(Error("offline"));
        if (issue === "short") data.pop();
        if (issue === "amount") data[150].amount = "12.5";
        if (issue === "duplicate") data[0].complex_id = start;
        resolve({ data, count: start || issue === "count" ? null : size, error: issue === "query" });
      },
    };
    return q;
  }};
  const result = await api.getPublicationTotals(db, board);
  return { ...result, calls };
}

test("home totals retry only failed ranges and use exact integer won", async () => {
  for (const [offset, reason] of [[0, "count"], [1000,"network"], [4000,"short"], [5000,"amount"], [6000,"duplicate"], [8000,"query"]]) {
    const r = await simulate((start, n) => start === offset && n === 1 && reason);
    assert.equal(r.publishedCount, size);
    assert.equal(r.publishedTotalKrw, String(BigInt(size) * amount));
    assert.equal(r.calls.size, 9);
    for (const [i, n] of r.calls) assert.equal(n, i === offset ? 2 : 1);
  }
});
test("home totals never return a partial sum or use an unverified count", async () => {
  for (const [offset, reason] of [[0,"network"], [4000,"duplicate"], [8000,"short"]]) {
    const r = await simulate(start => start === offset && reason);
    assert.equal(r.publishedCount, size);
    assert.equal(r.publishedTotalKrw, null);
    assert.equal(r.calls.get(offset), 2);
    for (const [i, n] of r.calls) if (i !== offset) assert.equal(n, 1);
  }
  const r = await simulate(() => "query", true);
  assert.equal(r.publishedCount, null);
  assert.equal(r.publishedTotalKrw, null);
});
