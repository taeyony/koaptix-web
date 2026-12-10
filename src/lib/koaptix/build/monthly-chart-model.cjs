// Run the released monthly history route, projection and SVG line splitter with
// their retained publication anchors. Only the DB reader is substituted.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const { createRequire } = Module;
const ts = require('typescript');

const hash = input => crypto.createHash('sha256').update(input).digest('base64url');
const priceToken = (id, date, amount) => hash(JSON.stringify([id, date, amount]));
const positive = v => Number.isSafeInteger(v) && v > 0;
const dateFormat = /^\d{4}-\d\d-\d\d$/;

function setup(app, anchors) {
  const oldLoad = Module._load;
  const route = path.join(app, 'src/app/api/complex-history/route.ts');
  const local = createRequire(route);
  Module._load = function(name, caller, ...rest) {
    if (name === 'server-only') return {};
    if (caller?.filename === route && name.endsWith('/koaptix/queries')) {
      return {
        COMPLEX_CHART_HISTORY_ROW_LIMIT: 2500,
        getComplexHistoryPublicAnchors: async ids => Object.fromEntries(ids.map(id => [id, anchors[id]])),
        getComplexChartHistories: async () => { throw Error('Reference series unexpectedly needs a DB fallback'); },
      };
    }
    return oldLoad.call(this, name, caller, ...rest);
  };
  for (const ext of ['.ts','.tsx']) require.extensions[ext] = (mod, file) =>
    mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'), { compilerOptions: {
      module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true,
    }}).outputText,file);
  global.fetch = () => { throw Error('Monthly chart capture is offline'); };
  return {
    route: local(route).GET,
    project: local('../../../lib/koaptix/valuationTrendPresentation.ts').projectValuationTrend,
    draw: local('../../../components/home/ComplexHistoryMiniChart.tsx').buildComplexHistoryChartModel,
    restorations: local('../../../lib/koaptix/verifiedValuationRestoration.ts').getVerifiedValuationRestoration,
  };
}

function assertMonthlyCalendar(id, window, expected, calendar, plotted) {
  assert.deepEqual(window, expected, id+' does not use the nationwide monthly window');
  const dates = Object.keys(calendar);
  assert(dates.every(day => day >= window.start && day <= window.end),
    id+' monthly slot outside the nationwide window');
  const priced = dates.filter(day => calendar[day].price).sort();
  assert.deepEqual(plotted, priced, id+' rendered amount dates or first/last price disagree with the reviewed calendar');
}

function visibleModel(series, anchor, source, modules, comparisonWindow) {
  const { complexId:id, range } = series;
  const history = range.valuationHistory;
  assert(history && range.basis==='reference', id+' missing reference series');
  const trend = modules.project({complexId:id, period:'monthly',basis:range.basis,history,
    generationId:anchor.generationId,publicationVersion:anchor.publicationVersion,
    snapshotDate:anchor.snapshotDate,anchorKrw:anchor.marketCapKrw});
  const points = trend?.points ?? history.points;
  const chart = modules.draw([{key:'amount',name:'시총',points}]);
  const displayed = new Map(chart.data.map(row => {
    const lines = chart.lines.flatMap((line,i) => row[line.key] == null ? [] : [i]);
    assert(lines.length===1 && positive(row.amount), id+' invalid plotted amount or line');
    return [row.snapshotDate,{value:row.amount,segment:lines[0]}];
  }));
  assert.equal(displayed.size, points.length, id+' displayed point count');
  const adjustments = new Map((trend?.adjustments ?? []).map(a => [a.date,a]));
  const restoration = modules.restorations(id,source,anchor);
  const held = new Map((trend?.remainingGaps ?? history.gaps).flatMap(g => (g.dates??[]).map(d => [d.date,d])));
  const scopes = new Map((range.referenceUpdate?.valuationScopes ?? (range.publishedAnchorScope ? [range.publishedAnchorScope] : []))
    .flatMap(s => s.dates.map(date => [date,[s.label,s.households]])));
  const states = {};
  const entries = trend?.periodEntries ?? history.periodEntries;
  for (const entry of entries) {
    const {date,value} = entry;
    const at = id+' '+date;
    assert(dateFormat.test(date) && !Object.hasOwn(states,date),at+' invalid calendar');
    const shown = displayed.get(date);
    if (value == null) {
      assert(!shown && !['confirmed','adjusted'].includes(entry.status),at+' unpriced date is drawn');
      const day = held.get(date);
      assert(day && day.reason?.trim(),at+' missing visitor-facing hold reason');
      const withdrawal = restoration?.revisions?.pending.get(date);
      const prev = withdrawal?.previousCapKrw;
      const reviewed = withdrawal?.proofId && withdrawal.publicReason === day.reason && day.previousEstimateKrw===prev;
      const dated=history.tradeTrendReview?.heldReasons?.[date] === day.reason ||
        restoration?.holds.get(date)?.publicReason === day.reason || reviewed;
      states[date] = {hold:entry.status,...(dated ? {datedReason:true} : {}),
        ...(reviewed && positive(prev) ? {withdrawn:priceToken(id,date,prev)} : {})};
      continue;
    }
    assert(positive(value) && shown?.value===value,at+' calendar differs from rendered amount');
    const adjustment = adjustments.get(date);
    const correction = restoration?.revisions?.corrections.get(date);
    const restored = restoration?.points.get(date);
    let method, counts, previous;
    if (adjustment) {
      assert(adjustment.value===value && adjustment.explanation?.trim() &&
        ['verified-trades','same-day-tie','two-trades','third_day_inclusive_avg_12m'].includes(adjustment.method),at+' incomplete adjustment');
      method=adjustment.method;
      counts=[adjustment.pricedHouseholds,adjustment.totalHouseholds];
      previous=adjustment.previousValue;
    } else if (entry.correction || entry.reconstruction) {
      const proof = entry.correction ? correction : restored;
      assert(proof?.proofId && proof.capKrw===value,at+' missing dated restoration proof');
      const basis=entry.correction??entry.reconstruction;
      assert(proof.pricedHouseholds===basis.pricedHouseholds && proof.totalHouseholds===basis.totalHouseholds,at+' scope mismatch');
      method=proof.priceMethod;
      counts=[proof.pricedHouseholds,proof.totalHouseholds];
      previous=proof.previousCapKrw;
    }
    if (entry.status==='adjusted') assert(method,at+' missing adjustment');
    if (counts) assert(positive(counts[0]) && positive(counts[1]) && counts[0]<=counts[1],at+' invalid household counts');
    if (previous!==undefined) assert(positive(previous),at+' invalid previous amount');
    states[date]={price:priceToken(id,date,value),line:shown.segment,
      ...(method ? {proof:hash(JSON.stringify([method,counts]))} : {}),
      ...(previous!==undefined ? {previous:priceToken(id,date,previous)} : {}),
      ...(scopes.has(date) ? {scope:hash(JSON.stringify(scopes.get(date)))} : {})};
  }
  assert([...displayed.keys()].every(d => states[d]?.price),id+' plotted date outside monthly calendar');
  const joins = (history.tradeTrendReview?.edges??[]).filter(e => e[2]).map(e=>e.slice(0,2));
  // The older pinned restoration record also proves same-method/same-scope endpoints.
  for (let i=1;i<chart.data.length;i++) {
    const l=chart.data[i-1].snapshotDate,r=chart.data[i].snapshotDate;
    const a=restoration?.bases.get(l),b=restoration?.bases.get(r);
    if (a && b && a.scopeKey===b.scopeKey && a.priceMethod===b.priceMethod &&
        a.capKrw===displayed.get(l).value && b.capKrw===displayed.get(r).value) joins.push([l,r]);
  }
  if (comparisonWindow) {
    assertMonthlyCalendar(id,range.comparisonWindow,comparisonWindow,states,chart.data.map(row=>row.snapshotDate));
  }
  return {states,joins};
}

async function capture(app, {verifyPublicAnchors=false}={}) {
  const data = name => JSON.parse(fs.readFileSync(path.join(app,'src/lib/koaptix/data',name+'.json'),'utf8'));
  const reference=data('complex-history-reference-20261015'), updates=data('complex-reference-updates');
  const {generationId,publicationVersion,snapshotDate} = reference.source;
  const firstMonthEnd=new Date(reference.dates[0]+'T00:00:00Z');
  firstMonthEnd.setUTCMonth(firstMonthEnd.getUTCMonth()+1,0);
  const firstClose=firstMonthEnd.toISOString().slice(0,10);
  const window=verifyPublicAnchors ? {start:firstClose<=updates.sourceCutoff ? firstClose : reference.dates[0],
    end:updates.sourceCutoff} : undefined;
  const ids=Object.keys({...reference.series,...updates.complexes}).sort((a,b)=>Number(a)-Number(b));
  const anchors={};
  for (const id of ids) {
    const cap=reference.series[id]?.at(-1) ?? updates.complexes[id]?.segments.flat().find(x=>x.date===snapshotDate)?.valueKrw;
    assert(positive(cap),id+' missing retained anchor');
    anchors[id]={generationId,publicationVersion,snapshotDate,marketCapKrw:cap};
  }
  const modules=setup(app,anchors);
  const sites={}, verifiedJoins={};
  for (let i=0;i<ids.length;i+=10) {
    const chunk=ids.slice(i,i+10);
    const response=await modules.route(new Request('http://offline.invalid/api/complex-history?range=since-base&source=reference&mode=monthly&complexId='+chunk.join(',')));
    const body=await response.json();
    assert.equal(response.status,200,JSON.stringify(body.error));
    assert.deepEqual(body.data.series.map(s=>s.complexId),chunk);
    for (const series of body.data.series) {
      const id=series.complexId;
      if (verifyPublicAnchors && series.range.basis==='reference' && series.range.valuationHistory?.points.length) {
        assert.deepEqual(series.range.reviewedNationalAnchor,anchors[id],id+' missing or stale monthly chart entry anchor');
      }
      const {states,joins}=visibleModel(series,anchors[id],reference.source,modules,window);
      sites[id]=states;
      verifiedJoins[id]=joins;
    }
  }
  assert(ids.length && Object.keys(sites).length===ids.length);
  return {model:{version:1,sites},verifiedJoins};
}

module.exports={capture,hash,setup,assertMonthlyCalendar};
