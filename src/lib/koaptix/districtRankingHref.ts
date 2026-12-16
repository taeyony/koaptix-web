import { parseDistrictIdentity, resolveCanonicalSidoLabel, resolveSidoFromUniverseCode } from "./districtIdentity";
import { getRankingUniverseRegistry } from "./universes";

// Reuse the public regional boards. National rows without province evidence
// cannot safely be filtered by a bare district name (for example, 중구).
export function getDistrictRankingHref(name: string, universeCode: string): string | null {
  const scopeSido = resolveSidoFromUniverseCode(universeCode);
  // Province summaries use short labels. Sejong has no lower municipal board.
  // Never reinterpret a district such as 경기 광주시 as 광주광역시.
  const province = resolveCanonicalSidoLabel(name.replace(/^세종\s+세종/, "세종"));
  if (province && (name.trim().length === 2 || province === "SEJONG_ALL")) {
    if (scopeSido && scopeSido !== province) return null;
    return getRankingUniverseRegistry().some(item => item.scope === "MACRO" && item.code === province)
      ? `/ranking?${new URLSearchParams({ universe: province })}` : null;
  }
  const district = parseDistrictIdentity(name);
  if (!district) return null;
  if (scopeSido && district.sido && scopeSido !== district.sido) return null;
  const sido = district.sido ?? scopeSido;
  if (!sido) return null;
  const registry = getRankingUniverseRegistry();
  const candidates = registry.filter(item => item.scope === "SIGUNGU" &&
    parseDistrictIdentity(item.label)?.sigungu === district.sigungu &&
    resolveSidoFromUniverseCode(item.code) === sido);
  if (candidates.length === 1) {
    return `/ranking?${new URLSearchParams({ universe: candidates[0].code })}`;
  }
  const macro = registry.find(item => item.code === sido && item.scope === "MACRO");
  if (!macro) return null;
  return `/ranking?${new URLSearchParams({ universe: macro.code, district: district.sigungu })}`;
}
