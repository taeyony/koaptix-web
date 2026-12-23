const test = require("node:test")
const assert = require("node:assert/strict")
const ts = require("typescript")
const fs = require("node:fs")
const {metrics} = require("../scripts/visit-metrics.cjs")
require.extensions[".ts"] = (m,p) => m._compile(ts.transpileModule(fs.readFileSync(p,"utf8"),{
  compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}
}).outputText,p)
const {measure,koreanDay,monthOf}=require("../src/lib/visits/model.ts")
const {decode}=require("../src/lib/visits/receive.ts")
const day=iso=>koreanDay(Date.parse(iso+"T04:00:00Z"))
const zero=day("2026-12-24")
function state(){
 let value=null
 return (n,action={hadSaved:false})=>{
  const {events,next}=measure(value,zero+n,action)
  assert.deepEqual(decode(events,zero+n),events.length?events:null)
  assert(events.every(e=>Object.keys(e.data).length<=2))
  value=next
  return events
 }
}
test("KST midnight and two calls on the same day",()=>{
 assert.equal(koreanDay(Date.parse("2026-12-23T15:00:00Z")),zero)
 assert.equal(koreanDay(Date.parse("2026-12-23T14:59:59Z")),zero-1)
 const run=state()
 assert.deepEqual(run(0).map(e=>e.name),["visit_empty","month_start"])
 assert.deepEqual(run(0),[])
 assert.deepEqual(run(1,{hadSaved:true}),[{name:"visit_saved",data:{week:"w0",gap:"d1"}}])
})
test("Boundaries of all six age and absence buckets",()=>{
 for(const [d,week,gap] of [[1,"w0","d1"],[2,"w0","d2_6"],[6,"w0","d2_6"],[7,"w1","d7_13"],
 [13,"w1","d7_13"],[14,"w2","d14_27"],[21,"w3","d14_27"],[27,"w3","d14_27"],
 [28,"w4","d28plus"],[34,"w4","d28plus"],[35,"w5plus","d28plus"],[89,"w5plus","d28plus"],[90,"w0","first"]]){
  const run=state();run(0)
  assert.deepEqual(run(d)[0].data,{week,gap})
 }
})
test("First day addition followed by removal, later re-add, then a single week-four count",()=>{
 const run=state();run(0)
 assert.equal(run(0,{hadSaved:false,change:"add",homeSet:true})[0].data.kind,"first_day")
 assert.equal(run(1,{hadSaved:true,change:"remove"})[1].name,"bookmark_remove")
 assert.equal(run(2,{hadSaved:false,change:"add"})[1].data.kind,"repeat")
 run(3,{hadSaved:true,change:"remove"})
 assert(!run(27).some(e=>e.name==="return_4w"))
 assert.deepEqual(run(28).at(-1),{name:"return_4w",data:{month:"2026-12",group:"saved"}})
 assert(!run(34).some(e=>e.name==="return_4w"))
})
test("Late registrations count in prevalence, not in the opening-day group",()=>{
 const run=state();run(0)
 assert.equal(run(1,{hadSaved:false,change:"add"})[1].data.kind,"later")
 const w=run(34,{hadSaved:true})
 assert.deepEqual(w.find(e=>e.name==="return_4w").data,{month:"2026-12",group:"empty"})
 assert.equal(w.at(-1).data.group,"saved")
})
test("Initial holder, unobserved return and D35 cutoff",()=>{
 const run=state();run(0,{hadSaved:true})
 assert.equal(run(0,{hadSaved:true,change:"add"})[0].data.kind,"repeat")
 assert(!run(35).some(e=>e.name==="return_4w"))
})
test("January 31, February 1 cohorts both mature on March 1",()=>{
 const run=state();const d=day("2027-01-31")-zero
 run(d);run(d+1,{hadSaved:true})
 const rows=run(d+29,{hadSaved:false,change:"add",homeSet:true})
 assert.equal(rows.length,6)
 assert.deepEqual(rows.filter(x=>x.name==="return_4w").map(x=>x.data.month),["2027-01","2027-02"])
})
test("No injection through corrupted storage or extra fields",()=>{
 const base=measure(null,zero,{hadSaved:false})
 for(const item of ["bad","{}",'{"first":0,"last":33}',JSON.stringify({first:zero,last:zero,cohorts:[{start:zero,group:"id",converted:false,returned:false}]})]){
  assert.deepEqual(measure(item,zero,{hadSaved:false}),base)
 }
 const m=monthOf(zero)
 const good={name:"home_set",data:{month:m}}
 for (const a of [[],null,[good,good],[{...good,id:"1"}],[{name:"search",data:{month:m}}],
 [{...good,data:{month:m,q:"sensitive"}}],[{...good,data:{month:"2025-12"}}],
 [{name:"visit_saved",data:{week:"w0",gap:"ID"}}],[{name:"return_4w",data:{month:m,group:"saved"}}],
 Array(7).fill(good)])assert.equal(decode(a,zero),null)
})
const sample={month:"2026-12",through:"2027-02-03",complete:true,openSaved:150,openEmpty:9850,addedDay0:50,addedLater:100,returnedSaved:40,returnedEmpty:980}
test("10k, 3 percent and 2x exact boundaries, incomplete and zero comparisons",()=>{
 const out=metrics(sample)
 assert.deepEqual(out.indicators,[true,true,true])
 assert.equal(out.throughNeeded,"2027-02-03")
 assert.equal(metrics({...sample,through:"2027-02-02"}).multiple,null)
 assert.equal(metrics({...sample,returnedEmpty:0}).multiple,null)
 assert.deepEqual(metrics({...sample,through:"2026-12-30"}).indicators,[null,null,null])
 assert.throws(()=>metrics({...sample,complete:false}))
 assert.throws(()=>metrics({...sample,returnedSaved:201}))
 assert.deepEqual(metrics({...sample,openEmpty:9849,addedLater:99,returnedSaved:39}).indicators,[false,false,false])
})
