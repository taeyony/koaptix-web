const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),z=require('node:zlib'),crypto=require('node:crypto');
function check(app,expect){
 const dir=path.join(app,'src/lib/koaptix'),data=name=>JSON.parse(fs.readFileSync(path.join(dir,'data',name+'.json'),'utf8'));
 const p=data('dong-edition').publication;
 const match=(ptr,k)=>{for(const f of ['date','event','generation','version'])assert.equal(ptr[f],p[f],k+' '+f)};
 assert.ok(p.event && p.generation && p.date && Number.isInteger(p.version));
 if(expect)match(expect,'plan');
 for(const key of ['district-edition','regional-survey','estimated-publication','top100-edition','weekly-chain','weekly-sales/sale-edition','detail-research','prepared-area-series']){
  const x=data(key);match(x.publication||x,key);
  if(x.asOf)assert.equal(x.asOf,p.date);
 }
 const raw=fs.readFileSync(path.join(dir,'share/public-boards.gz')),card=JSON.parse(z.gunzipSync(raw));
 match(card.publication,'public-boards.gz');
 const rows=card.regions.KOREA_ALL.rows;assert.equal(card.regions.KOREA_ALL.date,p.date);
 const people=new Map(rows.map(([id,name,won,rank],idx)=>{
  assert.equal(idx+1,rank);assert.deepEqual(card.people[id].slice(2),[won,rank]);assert.equal(card.people[id][0],name);return [id,[won,rank]];
 }));
 assert.equal(people.size,rows.length);
 for(const b of Object.values(data('dong-edition').boards))for(const [id,,won,rank]of b.rows)if(rank>0){
  assert.deepEqual(people.get(id),[won,rank]);people.delete(id)
 }
 assert.equal(people.size,0);
 return {publication:p,rows:rows.length,regions:Object.keys(card.regions).length,sha:crypto.createHash('sha256').update(raw).digest('hex')};
}
if(require.main===module)console.log(JSON.stringify(check(process.argv[2]||process.cwd(),process.argv[3]&&JSON.parse(fs.readFileSync(process.argv[3])))));
module.exports=check;
