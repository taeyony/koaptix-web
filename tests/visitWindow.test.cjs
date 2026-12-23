const test=require('node:test')
const assert=require('node:assert/strict')
const ts=require('typescript'),fs=require('node:fs')
require.extensions['.ts']=(m,p)=>m._compile(ts.transpileModule(fs.readFileSync(p,'utf8'),{
 compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText,p)
const {createVisitWindow,EVENT_LIMIT,WINDOW_MS}=require('../src/lib/visits/eventWindow.ts')
test('rolling window does not reset on a wall-clock minute',()=>{
 let t=59999
 const take=createVisitWindow(()=>t)
 assert.equal(EVENT_LIMIT,60);assert.equal(WINDOW_MS,60000)
 assert(take(58));t+=1;assert(!take(3));assert(take(2));assert(!take(1))
 t=119998;assert(!take(1));t++;assert(!take(59));assert(take(58))
 t++;assert(take(2));assert(!take(1))
})
test('invalid counts and clock do not open a new window',()=>{
 let t=1;const take=createVisitWindow(()=>t)
 for(const n of [0,61,-1,1.2,NaN])assert(!take(n))
 assert(take(60));t=0;assert.throws(()=>take(1));t=NaN;assert.throws(()=>take(1))
 t=2;assert(!take(1))
})
test('simultaneous reservations and independent workers',async()=>{
 const a=createVisitWindow(()=>1),b=createVisitWindow(()=>1)
 const jobs=await Promise.all(Array.from({length:100},async()=>a(6)))
 assert.equal(jobs.filter(Boolean).length,10)
 assert(!a(1));assert(b(60))
})
test('route reserves before delivery, never refunds SDK errors and rejects malformed input first',async()=>{
 // Inject a fake sink into this in-process copy of the route. No network.
 const filename=require.resolve('../src/app/api/visit/route.ts')
 process.env.NEXT_PUBLIC_KOAPTIX_VISITS_FROM='2026-12-18'
 process.env.VERCEL_ENV='production'
 process.env.VERCEL_WEB_ANALYTICS_ENDPOINT='http://127.0.0.1:43908/_vercel/insights/event'
 const orig=Date.now;Date.now=()=>Date.parse('2026-12-24T00:00:00Z')
 let sent=0
 const Module=require('node:module'), copy=new Module(filename,module)
 copy.filename=filename;copy.paths=module.paths
 copy.require=p=>p==='@vercel/analytics/server'?{track:async()=>{sent++;throw Error('offline')}}:Module.createRequire(filename)(p)
 const src=ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
 copy._compile(src,filename)
 const one=async(body)=>{
  const data=JSON.stringify(body)
  const host='127.0.0.1:43930',origin='http://'+host
  return (await copy.exports.POST(new Request(origin+'/api/visit',{method:'POST',headers:{host,origin,'content-type':'application/json','content-length':String(Buffer.byteLength(data))},body:data}))).status
 }
 const record={name:'home_set',data:{month:'2026-12'}}
 try {
  assert.equal(await one([{name:'bad'}]),400)
  const states=await Promise.all(Array.from({length:65},()=>one([record])))
  assert.equal(states.filter(x=>x===503).length,60)
  assert.equal(states.filter(x=>x===429).length,5)
  assert.equal(sent,60)
  assert.equal(await one([record]),429);assert.equal(sent,60)
  globalThis.__koaptixVisitWindowV1=()=>{throw Error('CLOCK')}
  assert.equal(await one([record]),503);assert.equal(sent,60)
 }finally{Date.now=orig;delete globalThis.__koaptixVisitWindowV1}
})
