import {readFileSync} from "node:fs";
import {gunzipSync} from "node:zlib";
import assert from "node:assert/strict";
import gate from "./chart-release-gate.cjs";
const json = name => JSON.parse(readFileSync(new URL("../data/"+name, import.meta.url),"utf8"));
const base=JSON.parse(gunzipSync(Buffer.from(json("area-history-v2.json").gzip,"base64")).toString("utf8"));
const review=json("area-history-review.json");
let restored=0, uncertain=0;
for (const [id,entry] of Object.entries(review.sites)) {
  assert(base.series[id],"review ID absent in released series");
  const old=base.series[id][1], dates=base.dates;
  const after=old.map((v,i)=>entry.restored?.[dates[i]]??v);
  const beforeSlots={},afterSlots={},joins=[];
  let oldLine=0,newLine=0;
  for(let i=0;i<dates.length;i++) {
    const day=dates[i],p=old[i],q=after[i];
    if (q!==null) assert(Number.isSafeInteger(q)&&q>0);
    if (entry.restored?.[day]!==undefined) { assert(p===null && i<dates.length-1); restored++; }
    if(p===null) oldLine++;
    if(q===null) newLine++;
    const point=(v,line,proof)=>v===null?{hold:"evidence",datedReason:true}:{price:String(v),scope:"area-v2/1",proof,line};
    beforeSlots[day]=point(p,oldLine,base.source);
    afterSlots[day]=point(q,newLine,p===null?review.source:base.source);
  }
  for (const day of entry.shortage ?? []) {
    const index = dates.indexOf(day);
    assert(index >= 0 && index < dates.length - 1 && after[index] === null, "shortage must be a blank historical month");
  }
  for(const [a,b,proof] of entry.joins??[]) {
    const i=dates.indexOf(a);
    assert(i>=0 && dates[i+1]===b && after[i]!==null && after[i+1]!==null && /^[a-f0-9]{64}$/.test(proof));
    joins.push([a,b]);
  }
  for(const [day,r] of Object.entries(entry.ranges??{})) {
    assert(dates.includes(day)&&old[dates.indexOf(day)]===r.previous && r.low<=r.previous && r.previous<=r.high && r.low<r.high);
    uncertain++;
  }
  assert(Object.keys(entry.restored??{}).every(k=>dates.includes(k)));
  const checked=gate.compare({version:1,sites:{[id]:beforeSlots}},{version:1,sites:{[id]:afterSlots}},{[id]:joins});
  assert.equal(checked.failureCount,0,JSON.stringify(checked.failures));
}
console.log("Reviewed monthly records",JSON.stringify({restored,uncertain,source:review.source}));
