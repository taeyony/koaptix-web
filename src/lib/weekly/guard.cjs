const {readFileSync}=require("node:fs"),{createHash}=require("node:crypto"),assert=require("node:assert/strict");
const current=require("./current.json");
module.exports=function guard(root){
 const {date,path,sha,mock}=current;
 assert(/^\/weekly-board\/\d{4}-\d\d-\d\d-[a-f0-9]{16}\.json$/.test(path));
 if(!mock){
   const start=current.effective;
   assert(start>=new Date(Date.parse(current.published)+9*3600000).toISOString().slice(0,10));
   assert(/^\d{4}-\d\d-\d\d$/.test(start) && new Date(start).toISOString().slice(0,10)===start);
 }
 const data=readFileSync(root+"/public"+path);
 assert.equal(createHash("sha256").update(data).digest("hex"),sha);
 const entry=require("./editions/"+date+".json");
 assert.deepEqual(entry.publication, require("../koaptix/data/dong-edition.json").publication);
 assert.equal(entry.date,date);assert.equal(entry.mock,mock);
 if(mock)assert(!process.env.VERCEL && /^http:\/\/127\.0\.0\.1:\d+$/.test(process.env.NEXT_PUBLIC_SUPABASE_URL||""),"simulation is local only");
 const board=require("../koaptix/data/dong-edition.json");
 const {publication,rows}=JSON.parse(data);
 assert.deepEqual(publication,board.publication);
 assert.deepEqual(publication,require("../koaptix/data/regional-survey.json").publication);
 for(const k of ["date","generation","event","version"])assert.equal(current[k],publication[k]);
 const leaders=require("./leaders.json");assert.deepEqual(leaders.current,publication);assert.equal(leaders.previous.date,entry.previous);
 const check={};
 for(const [code,b] of Object.entries(board.boards)){
   const official=b.rows.filter(r=>r[3]>0);
   official.forEach(([id,name,won,rank],i)=>{
    assert(!check[id]);
    check[id]=[name,won,rank,code,b.officialHeld||official.length<2?0:i+1];
   });
 }
 assert.deepEqual(rows,check);
};
