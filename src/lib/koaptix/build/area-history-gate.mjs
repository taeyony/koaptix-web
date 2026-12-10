import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import gate from './chart-release-gate.cjs';
const {compare}=gate;
function verify(envelope) {
  const raw=gunzipSync(Buffer.from(envelope.gzip,'base64'));
  assert.equal(createHash('sha256').update(raw).digest('hex'),envelope.sha256);
  const series=JSON.parse(raw), days=series.dates;
  assert.equal(days[0],'2024-01-31');
  assert(days.every((d,i)=>/^\d{4}-\d\d-\d\d$/.test(d)&&(!i||d>days[i-1])));
  assert(/^[a-f0-9]{64}$/.test(series.source));
  const totals=[0n,0n], counts=[0,0];
  for(const [id,sets] of Object.entries(series.series)) {
    assert(/^\d+$/.test(id) && sets.length===2);
    for(const [index,values] of sets.entries()) {
      assert.equal(values.length,days.length);
      const before={},after={};let line=0;
      for(const [i,v] of values.entries()) {
        const last=i===days.length-1;
        if(v!==null) {assert(Number.isSafeInteger(v)&&v>0);counts[index]++;}
        if(v===null) line++;
        const slot=v===null?{hold:'evidence',datedReason:true}:{price:String(v),proof:series.source,scope:'area-v2/'+index,line};
        after[days[i]]=slot;
        before[days[i]]=last?slot:{hold:'unrecorded'};
      }
      const result=compare({version:1,sites:{[id]:before}},{version:1,sites:{[id]:after}});
      assert.equal(result.failureCount,0,JSON.stringify(result.failures));
      assert(values.at(-1)>0);totals[index]+=BigInt(values.at(-1));
    }
    assert.equal(sets[0].at(-1),sets[1].at(-1));
  }
  assert(totals.every(v=>String(v)===series.total));
  return {sites:Object.keys(series.series).length,points:counts,total:series.total,source:series.source};
}
console.log('Area v2 chart validation',JSON.stringify(verify(JSON.parse(readFileSync(new URL('../data/area-history-v2.json',import.meta.url),'utf8')))));
