// Each build compares the candidate with the model produced by the deployment
// currently serving the canonical domain. Public snapshots contain no raw prices.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const {randomUUID} = require('node:crypto');
const {execFileSync} = require('node:child_process');
const {capture, hash} = require('./monthly-chart-model.cjs');
const publicFetch = global.fetch;
const ORIGIN = 'https://www.koaptix.com';
const DIRECTORY = 'koaptix-chart-model-v1';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// First rollout only. Verified against all 79,427 prices and 2,093 breaks from
// the retained 3,216-series public API/SVG capture of this exact older release.
const BOOTSTRAP = 'ca21106a-641d-4139-b8b9-e8cb30235c3e';
const BOOTSTRAP_HASH = 'yPxtNScVZNGzzA-uBNXOWbASMYx32wrDGN6zvePSM7E';
const sha = m => hash(JSON.stringify(m));

function compare(before, after, verifiedJoins={}) {
  assert(before.version===1 && after.version===1 && before.sites && after.sites,'Unsupported chart model');
  const report={sites:Object.keys(after.sites).length,oldPoints:0,points:0,oldConnections:0,
    leadingPoints:0,restoredPoints:0,latestPoints:0,interimCloses:0,corrections:0,withdrawals:0,
    addedBreaksInOlderHistory:0,addedBreaksInsidePreviousGaps:0,newLatestBreaks:0,
    failureCount:0,failures:[]};
  function fail(id,date,why) {
    report.failureCount++;
    if (report.failures.length<15) report.failures.push({id,date,why});
  }
  for (const [id,now] of Object.entries(after.sites)) report.points+=Object.values(now).filter(p=>p.price).length;
  for (const [id,old] of Object.entries(before.sites)) {
    const now=after.sites[id];
    if (!now) { fail(id,null,'SERIES_LOST'); continue; }
    const oldDays=Object.keys(old).sort(), newDays=Object.keys(now).sort();
    const prevPoints=oldDays.filter(d=>old[d].price), nextPoints=newDays.filter(d=>now[d].price);
    const prevFirst=prevPoints[0],prevLast=prevPoints.at(-1);
    const lastSlot=oldDays.at(-1);
    const nextSlot=newDays.find(d=>lastSlot && d>lastSlot && d.slice(0,7)===lastSlot.slice(0,7));
    // Monthly charts replace the current partial-month observation when the
    // same month's later observation arrives. Closed past months are immutable.
    const rolled=!!(lastSlot && !now[lastSlot] && nextSlot);
    if (rolled) report.interimCloses++;
    for (const day of oldDays) {
      if (rolled && day===lastSlot) {
        if (old[day].price) fail(id,day,'PUBLISHED_PRICE_DATE_LOST');
        if (old[day].price && !now[nextSlot].price && !now[nextSlot].datedReason)
          fail(id,nextSlot,'INTERIM_VALUE_REPLACED_WITHOUT_REASON');
        continue;
      }
      const a=old[day], b=now[day];
      if (!b) { fail(id,day,'CALENDAR_DATE_LOST'); continue; }
      if (!a.price) {
        if (b.price && !b.proof) fail(id,day,'HELD_MONTH_FILLED_WITHOUT_PROOF');
        if (b.hold && a.datedReason && !b.datedReason) fail(id,day,'DATED_HOLD_REASON_LOST');
        if (b.hold==='unrecorded' && a.hold!=='unrecorded') fail(id,day,'KNOWN_HOLD_REPLACED_BY_MISSING_RECORD');
        continue;
      }
      if (!b.price) {
        report.withdrawals++;
        fail(id,day,'PUBLISHED_PRICE_WITHDRAWN');
      } else if (b.price!==a.price) {
        report.corrections++;
        fail(id,day,'PUBLISHED_PRICE_CHANGED');
      } else {
        if (a.proof && !b.proof) fail(id,day,'DISPLAYED_EVIDENCE_LOST');
        if (a.previous && a.previous!==b.previous) fail(id,day,'ORIGINAL_VALUE_EVIDENCE_LOST');
        if ((a.proof && a.proof!==b.proof) || a.scope!==b.scope) fail(id,day,'EXISTING_PRICE_SCOPE_CHANGED');
      }
    }
    report.oldPoints+=prevPoints.length;
    for (const day of nextPoints) {
      if (old[day]?.price) continue;
      if (prevFirst && day<prevFirst) report.leadingPoints++;
      else if (!prevLast || day>prevLast) report.latestPoints++;
      else report.restoredPoints++;
      if (!old[day] && day<lastSlot && !now[day].proof) fail(id,day,'HISTORICAL_POINT_HAS_NO_RESTORATION');
    }
    const formerBreaks=[];
    for (let i=1;i<prevPoints.length;i++) {
      const l=prevPoints[i-1], oldRight=prevPoints[i];
      const r=rolled && oldRight===lastSlot ? nextSlot : oldRight;
      if (old[l].line===old[oldRight].line) {
        report.oldConnections++;
        if (!now[l]?.price || !now[r]?.price || now[l].line!==now[r].line) {
          fail(id,l+'/'+r,'VERIFIED_CONNECTION_LOST');
        }
        continue;
      }
      formerBreaks.push([l,oldRight]);
      if (now[l]?.price && now[r]?.price && now[l].line===now[r].line) {
        const covered=(verifiedJoins[id]??[]).filter(([a,b])=>a>=l && b<=r).sort(([a],[b])=>a.localeCompare(b));
        let reach=l;
        for (const [a,b] of covered) if (a<=reach && b>reach) reach=b;
        if (reach<r) {
          fail(id,l+'/'+r,'GAP_JOINED_WITHOUT_COMPATIBLE_ENDPOINTS');
        }
      }
    }
    const previous=new Set(formerBreaks.map(pair=>pair.join('/')));
    for (let i=1;i<nextPoints.length;i++) {
      const l=nextPoints[i-1],r=nextPoints[i];
      if (now[l].line===now[r].line || previous.has(l+'/'+r)) continue;
      if (prevFirst && r<=prevFirst) report.addedBreaksInOlderHistory++;
      else if (formerBreaks.some(([a,b])=>a<=l && r<=b)) report.addedBreaksInsidePreviousGaps++;
      else if (prevLast && l>=prevLast) report.newLatestBreaks++;
    }
  }
  return report;
}

async function get(url) {
  const res=await publicFetch(url,{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(30000)});
  assert(res.ok,'Previous production chart information unavailable ('+res.status+')');
  return res;
}
async function currentRelease() {
  const id=(await (await get(ORIGIN+'/koaptix-release.json')).json()).release;
  assert(uuid.test(id),'Invalid production release');
  return id;
}
function decode(bytes,release) {
  assert(bytes.length<=16*1024*1024,'Parent model too large');
  const envelope=JSON.parse(zlib.gunzipSync(bytes,{maxOutputLength:64*1024*1024}));
  assert(envelope.release===release && uuid.test(release) && envelope.model?.version===1 &&
    envelope.digest===sha(envelope.model),'Parent chart snapshot identity mismatch');
  return envelope;
}
async function loadParent(offlineFile) {
  if (offlineFile) {
    assert(!process.env.VERCEL && !process.env.VERCEL_ENV,'Hosted builds must use the current production parent');
    const bytes=fs.readFileSync(offlineFile);
    const {release}=JSON.parse(zlib.gunzipSync(bytes,{maxOutputLength:64*1024*1024}));
    return decode(bytes,release);
  }
  const release=await currentRelease();
  if (release===BOOTSTRAP) return {release,digest:BOOTSTRAP_HASH};
  const response=await get(ORIGIN+'/'+DIRECTORY+'/'+release+'.json.gz');
  return decode(Buffer.from(await response.arrayBuffer()),release);
}
function save(file, record) {
  fs.mkdirSync(path.dirname(file),{recursive:true});
  const tmp=file+'.'+randomUUID()+'.tmp';
  try {
    fs.writeFileSync(tmp,zlib.gzipSync(JSON.stringify(record)));
    fs.renameSync(tmp,file);
  } finally { if (fs.existsSync(tmp)) fs.unlinkSync(tmp); }
}
async function build(app,release,offlineFile) {
  assert(uuid.test(release),'Invalid candidate release');
  execFileSync(process.execPath,[path.join(app,'src/lib/koaptix/build/verify-monthly-chart-entry.cjs'),app],
    {cwd:app,stdio:'inherit'});
  const parent=await loadParent(offlineFile);
  const {model,verifiedJoins}=await capture(app,{verifyPublicAnchors:true});
  const digest=sha(model);
  if (!parent.model) assert.equal(digest,parent.digest,'First release must reproduce the full pre-migration model');
  const report=compare(parent.model??model,model,verifiedJoins);
  if (report.failureCount) throw Error('Monthly chart regression: '+JSON.stringify(report));
  if (!offlineFile) assert.equal(await currentRelease(),parent.release,'Production changed while comparing chart history');
  const record={release,parentRelease:parent.release,parentDigest:parent.digest,digest,report,model};
  save(path.join(app,'public',DIRECTORY,release+'.json.gz'),record);
  console.log('Monthly chart release gate',JSON.stringify({release,parent:parent.release,digest,...report}));
  return record;
}
if (require.main===module) {
  const [app,release]=process.argv.slice(2);
  build(path.resolve(app),release,process.env.KOAPTIX_CHART_PARENT_FILE).catch(err=>{console.error(err);process.exitCode=1;});
}
module.exports={compare,build,decode,save,sha,BOOTSTRAP,BOOTSTRAP_HASH};
