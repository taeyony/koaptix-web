/** Regenerate only from the verified, published weekly packet and the corresponding final pointer. */
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { gunzipSync, gzipSync } = require("node:zlib");
const { createHash } = require("node:crypto");
const read = p => JSON.parse(fs.readFileSync(p, "utf8"));
const digest = b => createHash("sha256").update(b).digest("hex");
const [bundle, pointer, expectedBundle, expectedPointer] = process.argv.slice(2);
const bytes = fs.readFileSync(bundle);
assert.equal(digest(bytes), expectedBundle);
assert.equal(digest(fs.readFileSync(pointer)),expectedPointer);
const {metadata, native_packet: packet, view_packet: view} = JSON.parse(gunzipSync(bytes));
const {passed, raw} = read(pointer);
const dir = path.resolve(__dirname,"../src/lib/koaptix/data");
const data = name => read(path.join(dir,name+".json"));
const {publication:p,boards:towns}=data("dong-edition");
assert(passed && raw.active_event_id===p.event && raw.publication_version===p.version && raw.active_generation_id===p.generation);
assert(packet.generation_id===p.generation && packet.target_rank_date===p.date);
const people = Object.create(null);
const item = r => [String(r.complex_id), r.name, Number(r.market_cap_krw),r.rank,"공식"];
const regions = Object.create(null);
const directory=data("verified-localities");
for (const [district, rows] of Object.values(directory)) {
  for (const [id,town,name] of rows) people[id]=[name,[district,town].filter(Boolean).join(" ")];
}
const sales=data("weekly-sales/sale-edition");
assert(sales.generation===p.generation && sales.event===p.event && sales.date===p.date && sales.version===p.version);
for(let i=0;i<64;i++){
  const stem=path.join(dir,"weekly-sales/records",String(i).padStart(2,"0"));
  const index=read(stem+".json"), file=fs.readFileSync(stem+".bin");
  for(const [id,[start,len,hash]] of Object.entries(index)){
    const block=file.subarray(start,start+len);
    assert.equal(digest(block),hash);
    const [name,region]=JSON.parse(gunzipSync(block));
    if (name && region) people[id]=[name,region];
  }
}
const prices = new Map();
for(const b of Object.values(towns))for(const [id,,amount,rank] of b.rows)if(rank>0){
  assert(!prices.has(id));prices.set(id,[amount,rank]);
}
for(const r of view.boards.KOREA_ALL.rows){
  const [id,name,money,rank]=item(r);
  assert.deepEqual(prices.get(id),[money,rank]);
  const m=metadata[id];
  people[id]=[name,[m.sigungu_name,m.legal_dong_name].filter(Boolean).join(" "),money,rank];
}
assert.equal(prices.size,view.boards.KOREA_ALL.rows.length);
assert.equal(packet.service_universes.length,Object.values(view.boards).filter(b=>b.rows.length).length);
for (const [code,b] of Object.entries(view.boards)) {
  const service=packet.service_universes.find(r=>r.universe_code===code);
  if (!b.rows.length) { assert(!service); continue; }
  assert(service && b.rows.length===service.expected_row_count && ["REFRESH","HOLD","NOTICE"].includes(b.mode));
  const rows=b.rows.map(item);
  assert(rows.every(([id,name,money,rank],i)=>rank===i+1 && id && name && Number.isSafeInteger(money) && money>0));
  regions[code]={rows,date:b.data_date,mode:b.mode};
}
const buf=Buffer.from(JSON.stringify({publication:p,regions,people}));
const dest=path.resolve(dir,"../share/public-boards.gz");
fs.writeFileSync(dest,gzipSync(buf,{level:9}),{flag:"wx"});
console.log({published:p.date,official:prices.size,regions:Object.keys(regions).length,people:Object.keys(people).length,sha256:digest(fs.readFileSync(dest))});
