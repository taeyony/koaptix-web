const test = require('node:test');
const assert = require('node:assert/strict');
const {gzipSync} = require('node:zlib');
const {compare,decode,sha,BOOTSTRAP} = require('../src/lib/koaptix/build/chart-release-gate.cjs');
const {assertMonthlyCalendar} = require('../src/lib/koaptix/build/monthly-chart-model.cjs');
const model = dates => ({version:1,sites:{'123':dates}});
const priced = (price,line=0,extra={}) => ({price,line,...extra});
const a='2024-04-30', b='2024-05-31', c='2024-06-30';
const before=model({[a]:priced('aa'),[b]:priced('bb'),[c]:priced('cc')});
const check = (old,next,...rest) => compare(old,model(next),...rest);

test('a reviewed gap shares the nationwide window and keeps its actual first and last amounts',()=>{
  const window={start:a,end:c};
  const dates={[a]:{hold:'held'},[b]:priced('bb'),[c]:priced('cc')};
  assert.doesNotThrow(()=>assertMonthlyCalendar('123',window,window,dates,[b,c]));
  assert.throws(()=>assertMonthlyCalendar('123',{start:b,end:c},window,dates,[b,c]),/nationwide/);
  assert.throws(()=>assertMonthlyCalendar('123',window,window,{...dates,'2024-07-31':{}},[b,c]),/outside/);
  assert.throws(()=>assertMonthlyCalendar('123',window,window,dates,[c]),/rendered/);
  assert.throws(()=>assertMonthlyCalendar('123',window,window,dates,[b,c,a]),/rendered/);
});

test('unexplained loss, price changes, and splitting an existing displayed line stop a release',()=>{
  for (const [next,reason] of [
    [{[a]:priced('aa'),[c]:priced('cc')},'CALENDAR_DATE_LOST'],
    [{...before.sites['123'],[b]:priced('bad')},'PUBLISHED_PRICE_CHANGED'],
    [{...before.sites['123'],[b]:priced('bb',1)},'VERIFIED_CONNECTION_LOST'],
    [{...before.sites['123'],[b]:{hold:'held'}},'PUBLISHED_PRICE_WITHDRAWN'],
  ]) assert(check(before,next).failures.some(f=>f.why===reason));
  assert(compare(before,{version:1,sites:{}}).failureCount);
});

test('keeps published amounts and their evidence when corrections or withdrawals are proposed',()=>{
  const corrected={...before.sites['123'],[b]:priced('correct',0,{proof:'verified',previous:'bb'})};
  const review=check(before,corrected);
  assert(review.failures.some(f => f.why === 'PUBLISHED_PRICE_CHANGED'));
  assert.equal(review.corrections,1);
  assert(check(model(corrected),{...corrected,[b]:priced('correct')}).failureCount);
  assert(check(before,{...corrected,[b]:priced('correct',0,{previous:'aa',proof:'verified'})}).failureCount);
  const withdrawn=check(before,{[a]:priced('aa'),[b]:{hold:'held',withdrawn:'bb'},[c]:priced('cc',1)});
  assert(withdrawn.failures.some(f => f.why === 'PUBLISHED_PRICE_WITHDRAWN'));
  assert.equal(withdrawn.withdrawals,1);
});

test('earlier points and internal restorations are distinguished from new splits',()=>{
  const old=model({[b]:priced('bb'),[c]:priced('cc')});
  const added=check(old,{[a]:priced('aa',0,{proof:'verified'}),[b]:priced('bb',1),[c]:priced('cc',1)});
  assert.equal(added.failureCount,0);
  assert.equal(added.addedBreaksInOlderHistory,1);
  const gap=model({[a]:priced('aa'),[b]:{hold:'held'},[c]:priced('cc',1)});
  assert(check(gap,before.sites['123']).failureCount);
  assert.equal(check(gap,{...before.sites['123'],[b]:priced('bb',0,{proof:'verified'})},{'123':[[a,b],[b,c]]}).failureCount,0);
  const boundary=model({[a]:priced('aa'),[b]:priced('bb',1)});
  const joined={[a]:priced('aa'),[b]:priced('bb')};
  assert(check(boundary,joined).failureCount);
  assert.equal(check(boundary,joined,{'123':[[a,b]]}).failureCount,0);
});

test('protects publicly explained holds and preserves a partial-month price alongside its later close',()=>{
  assert(check(model({[b]:{hold:'held',datedReason:true}}),{[b]:{hold:'unrecorded'}}).failureCount);
  assert(check(model({[b]:{hold:'conflict'}}),{[b]:{hold:'unrecorded'}}).failureCount);
  const interim=model({[a]:priced('aa'),'2024-05-14':priced('partial')});
  const closing=check(interim,{[a]:priced('aa'),[b]:priced('closed')});
  assert(closing.failures.some(f => f.why === 'PUBLISHED_PRICE_DATE_LOST'));
  assert.equal(check(interim,{...interim.sites['123'],[b]:priced('closed')}).failureCount,0);
  assert.equal(closing.interimCloses,1);
  assert(check(interim,{[a]:priced('aa'),[b]:{hold:'unrecorded'}}).failureCount);
});

test('rolling baseline must match the release identity and its contents',()=>{
  const encode=data=>gzipSync(JSON.stringify(data));
  const parent={release:BOOTSTRAP,model:before,digest:sha(before)};
  assert.equal(decode(encode(parent),BOOTSTRAP).digest,parent.digest);
  assert.throws(()=>decode(Buffer.from(JSON.stringify(parent)),BOOTSTRAP));
  assert.throws(()=>decode(encode({...parent,release:'wrong'}),BOOTSTRAP));
  assert.throws(()=>decode(encode({...parent,digest:'old'}),BOOTSTRAP));
});
