export type Official = [name:string, won:number, national:number, town:string, rank:number];
export type Prices = Record<string, Official>;
export type Visit = { date:string; edition:string; viewed:number; rows:Prices };
export const historyKey = "koaptix_weekly_home_v1";

export function difference(prev:Official, now:Official) {
  const amount = Math.abs(now[1]-prev[1])*100 >= prev[1];
  const town = prev[3] === now[3] && prev[4]>0 && now[4]>0 && prev[4]!==now[4];
  return {amount, town, show:amount || town};
}
export function isPrice(row:unknown): row is Official {
  return Array.isArray(row) && row.length===5 && typeof row[0]==="string" &&
    Number.isSafeInteger(row[1]) && row[1]>0 && row[1]<Number.MAX_SAFE_INTEGER/100 &&
    Number.isInteger(row[2]) && row[2]>0 && typeof row[3]==="string" &&
    Number.isInteger(row[4]) && row[4]>=0;
}
export function pick(ids:string[],source:Prices):Prices {
  return Object.fromEntries(ids.filter(id=>/^\d+$/.test(id) && isPrice(source[id])).map(id=>[id,source[id]]));
}
export function forgetRemoved(remaining:string[]) {
  try {
    const raw=localStorage.getItem(historyKey);
    if (!raw) return;
    const previous: Visit=JSON.parse(raw);
    const rows=pick(remaining,previous.rows);
    if (!Object.keys(rows).length) localStorage.removeItem(historyKey);
    else localStorage.setItem(historyKey,JSON.stringify({...previous,rows}));
  } catch { /* An optional comparison must never block bookmarking. */ }
}
