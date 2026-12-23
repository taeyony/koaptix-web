import positions from "./data/map-centres.json";
import { parseDistrictIdentity, resolveSidoFromUniverseCode } from "./districtIdentity";

const provinces: Record<string, string> = {
  SEOUL_ALL:"서울", BUSAN_ALL:"부산", DAEGU_ALL:"대구", INCHEON_ALL:"인천", GWANGJU_ALL:"광주",
  DAEJEON_ALL:"대전", ULSAN_ALL:"울산", SEJONG_ALL:"세종", GYEONGGI_ALL:"경기", GANGWON_ALL:"강원",
  CHUNGBUK_ALL:"충북", CHUNGNAM_ALL:"충남", JEONBUK_ALL:"전북", JEONNAM_ALL:"전남",
  GYEONGBUK_ALL:"경북", GYEONGNAM_ALL:"경남", JEJU_ALL:"제주",
};

// Representative district centres, never a building's address or a user's location.
export function districtCentre(code: string, name: string) {
  const raw = name.normalize("NFC").trim().replace(/\s+/g, " ");
  const area = resolveSidoFromUniverseCode(code);
  const combined = raw.match(/^(?:(?:광주|전남) )?전남광주통합특별시 (.+)$/);
  const parsed = parseDistrictIdentity(raw);
  if (area && parsed?.sido && parsed.sido !== area && !combined) return null;
  let key = raw;
  if (combined) {
    if (area && !["GWANGJU_ALL","JEONNAM_ALL"].includes(area)) return null;
    key = "전남광주통합특별시 " + combined[1];
  } else if (/^(?:세종 )?(?:대한민국 )?세종특별자치시(?: 세종특별자치시)?$/.test(raw)) {
    if (area && area !== "SEJONG_ALL") return null;
    key = "세종 세종특별자치시";
  } else if (parsed && (parsed.sido || area)) {
    const prefix = provinces[parsed.sido ?? area!];
    key = (prefix === "광주" || prefix === "전남" ? "전남광주통합특별시" : prefix) + " " + parsed.sigungu;
  }
  if (!Object.hasOwn(positions, key)) return null;
  const [lat,lng] = positions[key as keyof typeof positions];
  return {lat,lng};
}
