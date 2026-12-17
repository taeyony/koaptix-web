import { readFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import sharp from "sharp";
import { card, edition, fallback, type Card } from "./cards";

type Glyph = [width:number,path:string];
let glyphs:Record<string,Glyph>;
function loadFont(){
  // KOAPTIX Bold. Derived from the bundled SIL OFL variable subsets at weight 800.
  return glyphs ??= JSON.parse(gunzipSync(readFileSync(join(process.cwd(),"src/lib/koaptix/share/koaptix-bold.gz"))).toString());
}
function glyph(c:string) {
  const font=loadFont();
  return font[c] ?? font[c.normalize("NFKC")] ?? font["?"];
}
function units(s:string) {
  return Array.from(s).reduce((n,c)=>n+glyph(c)[0],0)/2048;
}
function line(text:string,x:number,y:number,px:number,color:string,w=1100,right=false){
  const size=Math.min(px,w/Math.max(.1,units(text)));
  let offset=0;
  const pieces=Array.from(text).map(c=>{
    const [width,path]=glyph(c);
    const el=path?'<path transform="translate('+offset+' 0)" d="'+path+'"/>':"";
    offset+=width;
    return el;
  });
  const left=right?x-size*units(text):x;
  return '<g fill="'+color+'" transform="translate('+left+' '+y+') scale('+(size/2048)+' '+(-size/2048)+')">'+pieces.join("")+'</g>';
}
function wrap(text:string,max:number){
  if(units(text)<=max) return [text];
  const letters=Array.from(text);
  let cut=0,best=Infinity;
  for(let i=1;i<letters.length;i++){
    const a=letters.slice(0,i).join("").trim(),b=letters.slice(i).join("").trim();
    const score=Math.abs(units(a)-units(b))+(letters[i]===" "?0:2)+(/^[,?!·)]/.test(b)?10:0);
    if(score<best){best=score;cut=i;}
  }
  return [letters.slice(0,cut).join("").trim(),letters.slice(cut).join("").trim()];
}
const mint="#63F7CD", white="#FAFDFF", fog="#BACDE0",gold="#FFE391";
function chart(values:number[]){
  const lo=Math.min(...values),range=Math.max(...values)-lo;
  if(!range) return "";
  const points=values.map((v,i)=>[Math.round(16+1120*i/(values.length-1)),Math.round(599-(v-lo)/range*139)]);
  const [x,y]=points[points.length-1];
  const path="M"+points.map(v=>v.join(",")).join(" L");
  return '<path fill="url(#area)" d="'+path+' V635 H16 Z"/><path d="'+path+'" fill="none" stroke="'+mint+'" stroke-width="10" stroke-linejoin="round" stroke-linecap="round"/><circle cx="'+x+'" cy="'+y+'" r="26" fill="'+mint+'" opacity=".18"/><circle cx="'+x+'" cy="'+y+'" r="12" fill="'+mint+'"/>';
}
export function design(d:Card) {
  const bits=[
    '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630"><defs><linearGradient id="base" x2="1" y2="1"><stop stop-color="#112642"/><stop offset="1" stop-color="#051323"/></linearGradient><linearGradient id="area" x2="0" y2="1"><stop stop-color="#35EEC3" stop-opacity=".5"/><stop offset="1" stop-color="#2471BA" stop-opacity=".03"/></linearGradient></defs><rect width="1200" height="630" fill="url(#base)"/>',
    '<path fill="'+mint+'" d="M56 87V61h14v26zm21 0V46h14v41zm21 0V30h14v57z"/>',
    line("KOAPTIX",128,87,58,white,285),
    line(d.date ? d.date.replaceAll("-",".")+" 기준" : "koaptix.com",1144,84,44,fog,470,true),
    '<path d="M56 117H1144" stroke="#395269" stroke-width="2"/>'
  ];
  if (d.kind==="list") {
    const rows=d.rows!;
    const alert=d.label.includes("보류")||d.label.includes("접전");
    bits.push(line(d.title,56,209,80,white,745),line(d.label,1144,205,53,alert?gold:mint,318,true));
    rows.forEach((r,i)=>{
      const y=306+i*130;
      const names=wrap(r.name,10.1);
      const x=r.label?188:62;
      bits.push('<path d="M56 '+(y-70)+'H1144" stroke="#334B61" stroke-width="2"/>',
        line(r.label,57,y+16,62,mint,115),
        line(r.amount,1144,y+14,58,r.amount.startsWith("추정")?gold:mint,392,true));
      names.forEach((name,n)=>bits.push(line(name,x,y+(names.length===1?17:n*55-12),names.length===1?62:51,white,731-x)));
    });
  } else if (d.kind==="place"){
    const names=wrap(d.title,11.4);
    bits.push(line(d.location!,56,183,51,fog));
    names.forEach((name,n)=>bits.push(line(name,52,names.length===1?327:272+n*90,names.length===1?124:94,white)));
    bits.push(line(d.position!,49,d.amount?492:535,d.position!.endsWith("위")?150:104,mint));
    if (d.amount) bits.push(line(d.amount,55,589,74,d.amount.startsWith("추정")?gold:white));
  } else {
    const text=d.title===fallback.title?["우리 아파트,","전국 몇 등일까?"]:wrap(d.title,9);
    const article=d.kind==="article";
    bits.push(line(d.label,56,187,52,mint));
    text.forEach((v,i)=>bits.push(line(v,49,(article?347:303)+i*(article?133:122),article?112:123,white)));
    if(d.trend) {
      bits.push(chart(d.trend));
      if(d.label!=="전국 주간 시범 지수") bits.push(line("전국 주간 시범 지수",55,500,37,fog,510));
    } else {
      bits.push('<path d="M56 575H865M1044 573h93l-46-45m46 45-46 45" fill="none" stroke="'+mint+'" stroke-width="10"/>');
    }
  }
  return bits.join("")+"</svg>";
}
export function encode(c:Card){
  return sharp(Buffer.from(design(c))).jpeg({quality:91,chromaSubsampling:"4:4:4"}).toBuffer();
}
export async function respond(view:string,id:string,official:boolean,version:string) {
  const data=version===edition?card(view,id,official):fallback;
  const headers={"Content-Type":"image/jpeg","Cache-Control":"public, max-age=60, s-maxage=300"};
  try {
    const body=await encode(data);
    if (data!==fallback) headers["Cache-Control"]="public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400";
    return new Response(new Uint8Array(body),{headers});
  } catch {
    return new Response(new Uint8Array(readFileSync(join(process.cwd(),"src/lib/koaptix/share/default.jpg"))),{headers});
  }
}
