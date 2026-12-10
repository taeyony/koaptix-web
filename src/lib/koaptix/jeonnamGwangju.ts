export const SPECIAL_CITY = "전남광주통합특별시";
export const REGION_DIRECTORY = "/regions/jeonnam-gwangju";
export const REGIONAL_BOARDS = ["GWANGJU_ALL", "JEONNAM_ALL"] as const;
export type RegionalBoard = (typeof REGIONAL_BOARDS)[number];

export function isRegionalBoard(code: string): code is RegionalBoard {
  return code === "GWANGJU_ALL" || code === "JEONNAM_ALL";
}

export const specialCityNames: readonly string[] = [SPECIAL_CITY, "전남광주특별시", "광주특별시", "전남광주"];
const historicNames = ["광주광역시", "전라남도", "전남"];
const gwangjuDistricts = new Set(["동구", "서구", "남구", "북구", "광산구"]);
// The administrative list also includes districts with no rows in a public board.
export const specialCityDistricts = [...gwangjuDistricts, "목포시", "여수시", "순천시", "나주시", "광양시",
  "담양군", "곡성군", "구례군", "고흥군", "보성군", "화순군", "장흥군", "강진군", "해남군", "영암군",
  "무안군", "함평군", "영광군", "장성군", "완도군", "진도군", "신안군"].sort((a,b) => a.localeCompare(b,"ko"));

export function normalizePlaceText(value: string) {
  return value.normalize("NFKC").trim().replace(/\s+/g, " ")
    .replace(/^전남\s*광주\s*(?:통합\s*)?특별시(?=\s|$)/, SPECIAL_CITY).toLowerCase();
}

export function isRegionalQuery(value: string) {
  const [first, second] = normalizePlaceText(value).split(" ");
  return specialCityNames.includes(first) || historicNames.includes(first) ||
    (first === "광주" && gwangjuDistricts.has(second));
}

export function regionDirectoryHref(query = "") {
  return query.trim() ? REGION_DIRECTORY + "?" + new URLSearchParams({ q: query.trim() }) : REGION_DIRECTORY;
}

export function broaderSearches(query: string) {
  const words = normalizePlaceText(query).split(" ").filter(Boolean);
  const prefix = words[0] || "";
  if (specialCityNames.includes(prefix) || historicNames.includes(prefix) || prefix === "광주") words.shift();
  const district = specialCityDistricts.find(name => name === words[0]);
  let boards: readonly RegionalBoard[] = REGIONAL_BOARDS;
  if (district) boards = [gwangjuDistricts.has(district) ? "GWANGJU_ALL" : "JEONNAM_ALL"];
  else if (["전남","전라남도"].includes(prefix)) boards = ["JEONNAM_ALL"];
  else if (["광주","광주광역시"].includes(prefix)) boards = ["GWANGJU_ALL"];
  return boards.map(board => ({board, href:"/ranking?" + new URLSearchParams({universe:board, q:words.join(" ")})}));
}

export function matchesRegionQuery(row: { name: string; district: string; dong: string; board: string }, query: string) {
  const parts = normalizePlaceText(query).split(" ").filter(Boolean);
  const first = parts[0];
  if (specialCityNames.includes(first)) parts.shift();
  else if (["광주", "광주광역시", "전남", "전라남도"].includes(first)) {
    if (row.board !== (first.startsWith("광주") ? "GWANGJU_ALL" : "JEONNAM_ALL")) return false;
    parts.shift();
  }
  const location = normalizePlaceText(row.district + " " + row.dong + " " + row.name).replace(/ /g, "");
  return parts.every(part => location.includes(part));
}
