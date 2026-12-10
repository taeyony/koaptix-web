import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import gate from './chart-release-gate.cjs';

function load(name, compressed = true) {
  const envelope = JSON.parse(readFileSync(new URL('../data/' + name, import.meta.url), 'utf8'));
  if (!compressed) return envelope;
  const raw = gunzipSync(Buffer.from(envelope.gzip, 'base64'));
  assert.equal(createHash('sha256').update(raw).digest('hex'), envelope.sha256);
  return JSON.parse(raw);
}

const weeks = load('area-history-tuesdays.json');
const months = load('area-history-v2.json');
const reviews = load('area-history-review.json', false).sites;
assert.equal(weeks.generation, months.generation);
assert.deepEqual(Object.keys(weeks.series).sort(), Object.keys(months.series).sort());
assert.equal(weeks.dates.at(-1), months.dates.at(-1));
assert.equal(weeks.codes[0], 'OK');
assert(Object.values(weeks.proofs).every(s => /^[0-9a-f]{64}$/.test(s)));
const calendar = weeks.dates.map((day,i) => {
  assert.equal(new Date(day).getUTCDay(), 2);
  if (i) assert.equal(Date.parse(day) - Date.parse(weeks.dates[i-1]), 7*86400000);
  return months.dates.indexOf(day);
});
let total = 0n;
for (const [id, [prices, reasons]] of Object.entries(weeks.series)) {
  assert.equal(prices.length, weeks.dates.length);
  assert.equal(reasons.length, prices.length);
  const before = {}, after = {};
  let line = 0;
  for (const [i, day] of weeks.dates.entries()) {
    const price = prices[i], reason = weeks.codes[Number(reasons[i])];
    assert(reason && (price === null ? reason !== 'OK' : reason === 'OK' && Number.isSafeInteger(price) && price > 0));
    if (price === null) line++;
    if (calendar[i] >= 0) {
      const previous = reviews[id]?.ranges?.[day] ? null : reviews[id]?.restored?.[day] ?? months.series[id][1][calendar[i]];
      assert.equal(price, previous, id + ' ' + day);
    }
    const slot = price === null ? {hold:reason, datedReason:true} : {price:String(price),proof:weeks.proofs['weekly.py'],scope:'area-v2/1',line};
    before[day] = i === prices.length-1 ? slot : {hold:'unrecorded'};
    after[day] = slot;
  }
  const result = gate.compare({version:1, sites:{[id]:before}}, {version:1, sites:{[id]:after}});
  assert.equal(result.failureCount, 0, JSON.stringify(result.failures));
  total += BigInt(prices.at(-1));
}
assert.equal(String(total), months.total);
console.log('Weekly chart gate passed', Object.keys(weeks.series).length, weeks.dates.length, String(total));
