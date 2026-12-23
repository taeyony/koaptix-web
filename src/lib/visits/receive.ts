import { gaps, monthOf, weeks, type VisitEvent } from "./model";

// Require an exact vocabulary, including the property names. Do not remove
// individual offending fields and then count the rest of a malformed request.
export function decode(value: unknown, today: number): VisitEvent[] | null {
  if (!Array.isArray(value) || value.length < 1 || value.length > 6) return null;
  const result: VisitEvent[] = [];
  const month = monthOf(today);
  const prior = new Set(Array.from({length: 7}, (_, i) => monthOf(today - 28 - i)));
  const seen = new Set<string>();
  for (const item of value) {
    if (!item || typeof item !== "object" || Object.keys(item).sort().join(",") !== "data,name") return null;
    const { name, data } = item;
    if (!data || typeof data !== "object" || Array.isArray(data)) return null;
    const keys = Object.keys(data).sort().join(",");
    let category: string;
    switch (name) {
      case "visit_saved": case "visit_empty":
        if (keys !== "gap,week" || !weeks.includes(data.week) || !gaps.includes(data.gap)) return null;
        result.push({ name, data: { week: data.week, gap: data.gap } });
        category = "visit";
        break;
      case "month_start": case "return_4w":
        if (keys !== "group,month" || !["saved", "empty"].includes(data.group) ||
            !(name === "month_start" ? month === data.month : prior.has(data.month))) return null;
        result.push({ name, data: { month: data.month, group: data.group } });
        category = name + data.month;
        break;
      case "bookmark_add":
        if (keys !== "kind,month" || month !== data.month ||
            !["first_day","later","repeat"].includes(data.kind)) return null;
        result.push({ name, data: { month, kind: data.kind } });
        category = "bookmark";
        break;
      case "bookmark_remove": case "home_set":
        if (keys !== "month" || month !== data.month) return null;
        result.push({ name, data: { month } });
        category = name === "home_set" ? name : "bookmark";
        break;
      default: return null;
    }
    if (seen.has(category)) return null;
    seen.add(category);
  }
  return result;
}
