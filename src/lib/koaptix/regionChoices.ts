import { SPECIAL_CITY, isRegionalBoard } from "./jeonnamGwangju";
import { INTEGRATED_DIRECTORY_SCOPE } from "./regionComplexDirectory";
import { getUniverseLabel } from "./universes";
import { resolveSidoFromUniverseCode } from "./districtIdentity";

export function regionChoices(options: readonly {code:string; label:string}[], selected?:string) {
  const choices: {code:string;label:string}[] = [];
  for (const option of options) {
    if (isRegionalBoard(option.code)) {
      if (!choices.some(r=>r.code===INTEGRATED_DIRECTORY_SCOPE))
        choices.push({code:INTEGRATED_DIRECTORY_SCOPE,label:SPECIAL_CITY});
      if (selected===option.code) choices.push({...option,label:"기존 공표 권역 · "+option.label});
      continue;
    }
    const province = option.code.startsWith("SGG_") ? resolveSidoFromUniverseCode(option.code) : null;
    const parent = province ? getUniverseLabel(province).replace(/\s*전체$/, "") : "";
    choices.push({...option,label: parent && !option.label.startsWith(parent) ? parent+" "+option.label : option.label});
  }
  return choices;
}
