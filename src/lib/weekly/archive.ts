import dec22 from "./editions/2026-12-22.json";

type Side = {
  top: (string|number)[]; gap:number|null; state:string;
  official:(string|number)[]|null; officialState:string;
  risk:{hidden:number;upper:number;unknown:number;above:number;sales:number};
};
export type Change = {code:string;name:string;group:string;officialChange:boolean;before:Side;after:Side};
type Issue={date:string;previous:string;mock:boolean;rows:Change[]};
// Append exactly one new import and entry per reviewed edition. Never use the latest board for archived amounts.
export const issues:ReadonlyArray<Issue>=[dec22];
if (new Set(issues.map(e=>e.date)).size!==issues.length) throw Error("duplicate week");
