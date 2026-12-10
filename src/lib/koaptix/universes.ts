/**
 * KOAPTIX public universe registry.
 * 노출 여부는 registry가 쥐지만, 실제 visible 운영은 DB readiness와 정렬해서 관리한다.
 */

export const DEFAULT_UNIVERSE_CODE = "KOREA_ALL";

export type MacroUniverseCode =
  | "KOREA_ALL"
  | "SEOUL_ALL"
  | "BUSAN_ALL"
  | "DAEGU_ALL"
  | "INCHEON_ALL"
  | "GWANGJU_ALL"
  | "DAEJEON_ALL"
  | "ULSAN_ALL"
  | "SEJONG_ALL"
  | "GYEONGGI_ALL"
  | "GANGWON_ALL"
  | "CHUNGBUK_ALL"
  | "CHUNGNAM_ALL"
  | "JEONBUK_ALL"
  | "JEONNAM_ALL"
  | "GYEONGBUK_ALL"
  | "GYEONGNAM_ALL"
  | "JEJU_ALL";

export type SggUniverseCode = `SGG_${string}`;

export type KnownUniverseCode = MacroUniverseCode | SggUniverseCode;

export type PrimaryServiceUniverseCode = KnownUniverseCode;

/**
 * 기존 UniverseSelector / 기타 컴포넌트 하위호환용 alias
 */
export type UniverseCode = KnownUniverseCode;

export type UniverseOption = {
  code: UniverseCode;
  label: string;
};

export type UniverseScope = "MACRO" | "SIGUNGU" | "CUSTOM";
export type UniverseRouteCapability = "home" | "search" | "ranking" | "map";
export type UniverseResolutionStatus =
  | "defaulted"
  | "enabled"
  | "disabled"
  | "hold"
  | "unexposed"
  | "unknown";
export type UniverseUnavailableReason =
  | "disabled_or_unexposed_universe"
  | "invalid_or_unknown_universe";

export type UniverseRegistryItem = {
  code: KnownUniverseCode;
  label: string;
  scope: UniverseScope;
  exposureStatus?: "public" | "coverage_warning" | "hold" | "disabled";

  enabled: boolean;

  homeEnabled: boolean;
  searchEnabled: boolean;
  rankingEnabled: boolean;
  mapEnabled: boolean;

  order: number;
};

const MACRO_UNIVERSE_REGISTRY: UniverseRegistryItem[] = [
  {
    code: "KOREA_ALL",
    label: "대한민국 전체",
    scope: "MACRO",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 1,
  },
  {
    code: "SEOUL_ALL",
    label: "서울 전체",
    scope: "MACRO",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 2,
  },
  {
    code: "BUSAN_ALL",
    label: "부산 전체",
    scope: "MACRO",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 3,
  },
  {
    code: "DAEGU_ALL",
    label: "대구 전체",
    scope: "MACRO",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 4,
  },
  {
    code: "INCHEON_ALL",
    label: "인천 전체",
    scope: "MACRO",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 5,
  },
  {
    code: "GWANGJU_ALL",
    label: "광주 전체",
    scope: "MACRO",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 6,
  },
  {
    code: "DAEJEON_ALL",
    label: "대전 전체",
    scope: "MACRO",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 7,
  },
  {
    code: "ULSAN_ALL",
    label: "울산 전체",
    scope: "MACRO",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 8,
  },
  {
    code: "SEJONG_ALL",
    label: "세종 전체",
    scope: "MACRO",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 9,
  },
  {
    code: "GYEONGGI_ALL",
    label: "경기 전체",
    scope: "MACRO",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 10,
  },
   {
    code: "GANGWON_ALL",
    label: "강원 전체",
    scope: "MACRO",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 11,
  },
  {
    code: "CHUNGBUK_ALL",
    label: "충북 전체",
    scope: "MACRO",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 12,
  },
  {
    code: "CHUNGNAM_ALL",
    label: "충남 전체",
    scope: "MACRO",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 13,
  },
  {
    code: "JEONBUK_ALL",
    label: "전북 전체",
    scope: "MACRO",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 14,
  },
  {
    code: "JEONNAM_ALL",
    label: "전남 전체",
    scope: "MACRO",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 15,
  },
  {
    code: "GYEONGBUK_ALL",
    label: "경북 전체",
    scope: "MACRO",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 16,
  },
  {
    code: "GYEONGNAM_ALL",
    label: "경남 전체",
    scope: "MACRO",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 17,
  },
  {
    code: "JEJU_ALL",
    label: "제주 전체",
    scope: "MACRO",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 18,
  },
];

/**
 * SGG는 additive only 2차 확장 대상.
 * 현재는 실제 DB readiness가 확인된 일부만 staged exposure 한다.
 */
const SGG_UNIVERSE_REGISTRY: UniverseRegistryItem[] = [
  {
    code: "SGG_11710",
    label: "송파구",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 101,
  },
  {
    code: "SGG_11650",
    label: "서초구",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 102,
  },
  {
    code: "SGG_11680",
    label: "강남구",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 103,
  },
  {
    code: "SGG_41135",
    label: "성남시 분당구",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 104,
  },
  {
    code: "SGG_11440",
    label: "마포구",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 105,
  },
  {
    code: "SGG_11560",
    label: "영등포구",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 106,
  },
  {
    code: "SGG_11590",
    label: "동작구",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 107,
  },
  {
    code: "SGG_11500",
    label: "강서구",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 108,
  },
  {
    code: "SGG_11290",
    label: "성북구",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 109,
  },
  {
    code: "SGG_11230",
    label: "동대문구",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 110,
  },

  // Batch 2 — Seoul core SGG staged exposure
  {
    code: "SGG_11740",
    label: "강동구",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 111,
  },
  {
    code: "SGG_11470",
    label: "양천구",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 112,
  },
  {
    code: "SGG_11170",
    label: "용산구",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 113,
  },
  {
    code: "SGG_11410",
    label: "서대문구",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 114,
  },
  {
    code: "SGG_11200",
    label: "성동구",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 115,
  },

  // Batch 1 — 2026-04-19 staged exposure from confirmed SGG candidates
  {
    code: "SGG_11110",
    label: "종로구",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 116,
  },
  {
    code: "SGG_11140",
    label: "중구",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 117,
  },
  {
    code: "SGG_11215",
    label: "광진구",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 118,
  },

  // Batch 2 — 2026-04-19 staged exposure from confirmed SGG candidates
  {
    code: "SGG_11260",
    label: "중랑구",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 119,
  },
  {
    code: "SGG_11305",
    label: "강북구",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 120,
  },
  {
    code: "SGG_11320",
    label: "도봉구",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 121,
  },

  // Batch 3 - 2026-04-20 staged exposure from confirmed SGG candidates
  {
    code: "SGG_11350",
    label: "노원구",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 122,
  },
  {
    code: "SGG_11380",
    label: "은평구",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 123,
  },
  {
    code: "SGG_11530",
    label: "구로구",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 124,
  },

  // Batch 4 - 2026-04-21 staged exposure from confirmed SGG candidates
  {
    code: "SGG_11545",
    label: "금천구",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 125,
  },
  {
    code: "SGG_11620",
    label: "관악구",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 126,
  },

  // Batch 5 - 2026-04-21 staged exposure from confirmed SGG candidates
  {
    code: "SGG_41360",
    label: "남양주시",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 127,
  },
  {
    code: "SGG_48250",
    label: "김해시",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 128,
  },

  // Batch 6 - 2026-04-22 staged exposure from confirmed SGG candidates
  {
    code: "SGG_41465",
    label: "용인시 수지구",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 129,
  },
  {
    code: "SGG_41220",
    label: "평택시",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 130,
  },

  // Batch 7 - 2026-04-22 staged exposure from confirmed SGG candidates
  {
    code: "SGG_41463",
    label: "용인시 기흥구",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 131,
  },
  {
    code: "SGG_29170",
    label: "북구",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 132,
  },

  // Batch 8 - 2026-04-22 staged exposure from confirmed SGG candidates
  {
    code: "SGG_28260",
    label: "서구",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 133,
  },
  {
    code: "SGG_27290",
    label: "달서구",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 134,
  },

  // Batch 9 - 2026-04-22 staged exposure from confirmed SGG candidates
  {
    code: "SGG_31140",
    label: "남구",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 135,
  },
  {
    code: "SGG_27260",
    label: "수성구",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 136,
  },

  // Batch 10 - 2026-04-22 staged exposure from confirmed SGG candidates
  {
    code: "SGG_41150",
    label: "의정부시",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 137,
  },
  {
    code: "SGG_41390",
    label: "시흥시",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 138,
  },

  // Batch 11 - 2026-04-22 staged exposure from confirmed SGG candidates
  {
    code: "SGG_44133",
    label: "천안시 서북구",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 139,
  },
  {
    code: "SGG_29200",
    label: "광산구",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 140,
  },
  // Batch 12 - 2026-04-22 staged exposure from confirmed SGG candidates
  {
    code: "SGG_27230",
    label: "북구",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 141,
  },
  {
    code: "SGG_26350",
    label: "해운대구",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 142,
  },

  // Batch 13 - 2026-04-22 staged exposure from confirmed SGG candidates
  {
    code: "SGG_28185",
    label: "연수구",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 143,
  },
  {
    code: "SGG_48330",
    label: "양산시",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 144,
  },

  // Batch 14 - 2026-04-22 staged exposure from confirmed SGG candidates
  {
    code: "SGG_41173",
    label: "안양시 동안구",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 145,
  },
  {
    code: "SGG_48170",
    label: "진주시",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 146,
  },

  // Batch 15 - 2026-04-23 staged exposure from confirmed SGG candidates
  {
    code: "SGG_48310",
    label: "거제시",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 147,
  },
  {
    code: "SGG_26410",
    label: "금정구",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 148,
  },

  // Batch 16 - 2026-04-23 staged exposure from confirmed SGG candidates
  {
    code: "SGG_26290",
    label: "남구",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 149,
  },
  {
    code: "SGG_48123",
    label: "창원시 성산구",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 150,
  },

  // Batch 17 - 2026-04-23 staged exposure from confirmed SGG candidates
  {
    code: "SGG_50110",
    label: "제주시",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 151,
  },
  {
    code: "SGG_41171",
    label: "안양시 만안구",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 152,
  },

  // Batch 18 - 2026-04-23 staged exposure from confirmed SGG candidates
  {
    code: "SGG_26110",
    label: "중구",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 153,
  },
  {
    code: "SGG_26140",
    label: "서구",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 154,
  },

  // Batch 19 - 2026-04-23 staged exposure from confirmed SGG candidates
  {
    code: "SGG_26170",
    label: "동구",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 155,
  },
  {
    code: "SGG_26200",
    label: "영도구",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 156,
  },

  // Batch 20 - 2026-04-23 staged exposure from confirmed SGG candidates
  {
    code: "SGG_26230",
    label: "부산진구",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 157,
  },
  {
    code: "SGG_26260",
    label: "동래구",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 158,
  },

  // Batch 21 - 2026-04-23 staged exposure from confirmed SGG candidates
  {
    code: "SGG_26320",
    label: "북구",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 159,
  },
  {
    code: "SGG_26380",
    label: "사하구",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 160,
  },

  // Batch 22 - 2026-04-24 staged exposure from confirmed SGG candidates
  {
    code: "SGG_26440",
    label: "강서구",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 161,
  },
  {
    code: "SGG_26470",
    label: "연제구",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 162,
  },

  // Batch 23 - 2026-04-24 staged exposure from confirmed SGG candidates
  {
    code: "SGG_26500",
    label: "수영구",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 163,
  },
  {
    code: "SGG_26530",
    label: "사상구",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 164,
  },

  // Batch 24 - 2026-04-24 staged exposure from confirmed SGG candidates
  {
    code: "SGG_26710",
    label: "기장군",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 165,
  },
  {
    code: "SGG_27110",
    label: "중구",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 166,
  },

  // Batch 25 - 2026-04-25 staged exposure from confirmed SGG candidates
  {
    code: "SGG_27140",
    label: "동구",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 167,
  },
  {
    code: "SGG_27170",
    label: "서구",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 168,
  },

  // Batch 26 - 2026-04-25 staged exposure from confirmed SGG candidates
  {
    code: "SGG_27200",
    label: "남구",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 169,
  },
  {
    code: "SGG_27710",
    label: "달성군",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 170,
  },

  // Batch 27 - 2026-04-25 staged exposure from confirmed SGG candidates
  {
    code: "SGG_27720",
    label: "군위군",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 171,
  },
  {
    code: "SGG_28110",
    label: "중구",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 172,
  },

  // Batch 28 - 2026-04-25 staged exposure from confirmed SGG candidates
  {
    code: "SGG_28140",
    label: "동구",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 173,
  },
  {
    code: "SGG_28177",
    label: "미추홀구",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 174,
  },

  // Batch 29 - 2026-04-25 staged exposure from confirmed SGG candidates
  {
    code: "SGG_28200",
    label: "남동구",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 175,
  },
  {
    code: "SGG_28237",
    label: "부평구",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 176,
  },

  // Batch 30 - 2026-04-25 staged exposure from confirmed SGG candidates
  {
    code: "SGG_28245",
    label: "계양구",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 177,
  },
  {
    code: "SGG_28710",
    label: "강화군",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 178,
  },

  // Batch 31 - 2026-04-25 staged exposure from confirmed SGG candidates
  {
    code: "SGG_29110",
    label: "동구",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 179,
  },
  {
    code: "SGG_29140",
    label: "서구",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 180,
  },
  {
    code: "SGG_51110",
    label: "춘천시",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 181,
  },
  {
    code: "SGG_51150",
    label: "강릉시",
    scope: "SIGUNGU",
    exposureStatus: "hold",
    enabled: false,
    homeEnabled: false,
    searchEnabled: false,
    rankingEnabled: false,
    mapEnabled: false,
    order: 182,
  },
  {
    code: "SGG_51820",
    label: "강원 고성군",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 183,
  },
  {
    code: "SGG_52113",
    label: "전주시 덕진구",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 184,
  },
  {
    code: "SGG_52111",
    label: "전주시 완산구",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 185,
  },
  {
    code: "SGG_29155",
    label: "광주광역시 남구",
    scope: "SIGUNGU",
    enabled: true,
    homeEnabled: true,
    searchEnabled: true,
    rankingEnabled: true,
    mapEnabled: true,
    order: 186,
  },
];

/**
 * KOAPTIX service-exposed universe registry.
 *
 * 원칙:
 * - canonical contract는 universe_code 하나로 통일한다.
 * - 사용자 표시는 한글 Alias로 분리한다.
 * - 실제 서비스에 노출할 universe는 이 registry에서만 관리한다.
 * - DB에 snapshot/board가 존재해도 registry enabled가 아니면 화면에 노출하지 않는다.
 */
export const PUBLIC_UNIVERSE_REGISTRY: UniverseRegistryItem[] = [
  ...MACRO_UNIVERSE_REGISTRY,
  ...SGG_UNIVERSE_REGISTRY,
].sort((a, b) => a.order - b.order);

const SGG_HOLD_UNIVERSE_CODES = new Set<KnownUniverseCode>(["SGG_51150"]);

function isServiceExposedUniverse(universe: UniverseRegistryItem) {
  return (
    universe.enabled &&
    universe.exposureStatus !== "hold" &&
    universe.exposureStatus !== "disabled" &&
    !SGG_HOLD_UNIVERSE_CODES.has(universe.code)
  );
}

const ENABLED_UNIVERSE_SET = new Set(
  PUBLIC_UNIVERSE_REGISTRY.filter(isServiceExposedUniverse).map((u) => u.code),
);

const PRIMARY_SERVICE_UNIVERSE_SET = new Set<PrimaryServiceUniverseCode>(
  PUBLIC_UNIVERSE_REGISTRY.filter(isServiceExposedUniverse).map((u) => u.code),
);

const UNIVERSE_REGISTRY_MAP = new Map(
  PUBLIC_UNIVERSE_REGISTRY.map((u) => [u.code, u]),
);

const UNIVERSE_LABEL_MAP = new Map(
  PUBLIC_UNIVERSE_REGISTRY.map((u) => [u.code, u.label]),
);

const MACRO_UNIVERSE_ALIAS_MAP: Record<string, MacroUniverseCode> = {
  KOREA: "KOREA_ALL",
  KOREA_ALL: "KOREA_ALL",
  SEOUL: "SEOUL_ALL",
  SEOUL_ALL: "SEOUL_ALL",
  BUSAN: "BUSAN_ALL",
  BUSAN_ALL: "BUSAN_ALL",
  DAEGU: "DAEGU_ALL",
  DAEGU_ALL: "DAEGU_ALL",
  INCHEON: "INCHEON_ALL",
  INCHEON_ALL: "INCHEON_ALL",
  GWANGJU: "GWANGJU_ALL",
  GWANGJU_ALL: "GWANGJU_ALL",
  DAEJEON: "DAEJEON_ALL",
  DAEJEON_ALL: "DAEJEON_ALL",
  ULSAN: "ULSAN_ALL",
  ULSAN_ALL: "ULSAN_ALL",
  SEJONG: "SEJONG_ALL",
  SEJONG_ALL: "SEJONG_ALL",
  GYEONGGI: "GYEONGGI_ALL",
  GYEONGGI_ALL: "GYEONGGI_ALL",
  GANGWON: "GANGWON_ALL",
  GANGWON_ALL: "GANGWON_ALL",
  CHUNGBUK: "CHUNGBUK_ALL",
  CHUNGBUK_ALL: "CHUNGBUK_ALL",
  CHUNGNAM: "CHUNGNAM_ALL",
  CHUNGNAM_ALL: "CHUNGNAM_ALL",
  JEONBUK: "JEONBUK_ALL",
  JEONBUK_ALL: "JEONBUK_ALL",
  JEONNAM: "JEONNAM_ALL",
  JEONNAM_ALL: "JEONNAM_ALL",
  GYEONGBUK: "GYEONGBUK_ALL",
  GYEONGBUK_ALL: "GYEONGBUK_ALL",
  GYEONGNAM: "GYEONGNAM_ALL",
  GYEONGNAM_ALL: "GYEONGNAM_ALL",
  JEJU: "JEJU_ALL",
  JEJU_ALL: "JEJU_ALL",
};

function toNormalizedUpperCode(input: string) {
  return input.trim().toUpperCase();
}

function isSggUniverseCode(code: string): code is SggUniverseCode {
  return /^SGG_\d{5}$/.test(code);
}

function toUniverseCodeCandidate(input: string) {
  const code = toNormalizedUpperCode(input);
  return MACRO_UNIVERSE_ALIAS_MAP[code] ?? code;
}

function isCapabilityEnabled(
  universe: UniverseRegistryItem,
  capability?: UniverseRouteCapability,
) {
  if (!capability) return true;

  if (capability === "home") return universe.homeEnabled;
  if (capability === "search") return universe.searchEnabled;
  if (capability === "ranking") return universe.rankingEnabled;
  return universe.mapEnabled;
}

function getUnavailableStatus(universe: UniverseRegistryItem) {
  if (universe.exposureStatus === "hold") return "hold";
  if (universe.exposureStatus === "disabled") return "disabled";
  return "disabled";
}

export type UniverseRequestResolution = {
  rawInput: string | null;
  requestedUniverseCode: string;
  renderedUniverseCode: string;
  universeCode: string;
  universeResolutionStatus: UniverseResolutionStatus;
  universeUnavailable: boolean;
  reason: UniverseUnavailableReason | null;
  defaulted: boolean;
  registryItem: UniverseRegistryItem | null;
};

export function normalizeUniverseCode(
  input?: string | null,
): KnownUniverseCode {
  if (!input) return DEFAULT_UNIVERSE_CODE;

  const code = toNormalizedUpperCode(input);

  if (code === "KOREA" || code === "KOREA_ALL") return "KOREA_ALL";
  if (code === "SEOUL" || code === "SEOUL_ALL") return "SEOUL_ALL";
  if (code === "BUSAN" || code === "BUSAN_ALL") return "BUSAN_ALL";
  if (code === "DAEGU" || code === "DAEGU_ALL") return "DAEGU_ALL";
  if (code === "INCHEON" || code === "INCHEON_ALL") return "INCHEON_ALL";
  if (code === "GWANGJU" || code === "GWANGJU_ALL") return "GWANGJU_ALL";
  if (code === "DAEJEON" || code === "DAEJEON_ALL") return "DAEJEON_ALL";
  if (code === "ULSAN" || code === "ULSAN_ALL") return "ULSAN_ALL";
  if (code === "SEJONG" || code === "SEJONG_ALL") return "SEJONG_ALL";
  if (code === "GYEONGGI" || code === "GYEONGGI_ALL") return "GYEONGGI_ALL";
  if (code === "GANGWON" || code === "GANGWON_ALL") return "GANGWON_ALL";
  if (code === "CHUNGBUK" || code === "CHUNGBUK_ALL") return "CHUNGBUK_ALL";
  if (code === "CHUNGNAM" || code === "CHUNGNAM_ALL") return "CHUNGNAM_ALL";
  if (code === "JEONBUK" || code === "JEONBUK_ALL") return "JEONBUK_ALL";
  if (code === "JEONNAM" || code === "JEONNAM_ALL") return "JEONNAM_ALL";
  if (code === "GYEONGBUK" || code === "GYEONGBUK_ALL") return "GYEONGBUK_ALL";
  if (code === "GYEONGNAM" || code === "GYEONGNAM_ALL") return "GYEONGNAM_ALL";
  if (code === "JEJU" || code === "JEJU_ALL") return "JEJU_ALL";

  if (isSggUniverseCode(code)) return code;

  return DEFAULT_UNIVERSE_CODE;
}

export function resolveUniverseRequest(
  input?: string | null,
  options: { capability?: UniverseRouteCapability } = {},
): UniverseRequestResolution {
  const rawInput =
    typeof input === "string"
      ? input
      : input === null || input === undefined
        ? null
        : String(input);
  const hasExplicitInput =
    typeof rawInput === "string" && rawInput.trim().length > 0;

  if (!hasExplicitInput) {
    const registryItem = UNIVERSE_REGISTRY_MAP.get(DEFAULT_UNIVERSE_CODE) ?? null;
    return {
      rawInput,
      requestedUniverseCode: DEFAULT_UNIVERSE_CODE,
      renderedUniverseCode: DEFAULT_UNIVERSE_CODE,
      universeCode: DEFAULT_UNIVERSE_CODE,
      universeResolutionStatus: "defaulted",
      universeUnavailable: false,
      reason: null,
      defaulted: true,
      registryItem,
    };
  }

  const candidate = toUniverseCodeCandidate(rawInput);
  const registryItem = UNIVERSE_REGISTRY_MAP.get(
    candidate as KnownUniverseCode,
  ) ?? null;

  if (!registryItem) {
    const isUnexposedSgg = isSggUniverseCode(candidate);
    return {
      rawInput,
      requestedUniverseCode: candidate,
      renderedUniverseCode: candidate,
      universeCode: candidate,
      universeResolutionStatus: isUnexposedSgg ? "unexposed" : "unknown",
      universeUnavailable: true,
      reason: isUnexposedSgg
        ? "disabled_or_unexposed_universe"
        : "invalid_or_unknown_universe",
      defaulted: false,
      registryItem: null,
    };
  }

  const exposed = isServiceExposedUniverse(registryItem);
  const capabilityEnabled = isCapabilityEnabled(
    registryItem,
    options.capability,
  );

  if (!exposed || !capabilityEnabled) {
    return {
      rawInput,
      requestedUniverseCode: registryItem.code,
      renderedUniverseCode: registryItem.code,
      universeCode: registryItem.code,
      universeResolutionStatus: getUnavailableStatus(registryItem),
      universeUnavailable: true,
      reason: "disabled_or_unexposed_universe",
      defaulted: false,
      registryItem,
    };
  }

  return {
    rawInput,
    requestedUniverseCode: registryItem.code,
    renderedUniverseCode: registryItem.code,
    universeCode: registryItem.code,
    universeResolutionStatus: "enabled",
    universeUnavailable: false,
    reason: null,
    defaulted: false,
    registryItem,
  };
}

export function buildUniverseResolutionMetadata(
  resolution: UniverseRequestResolution,
) {
  return {
    universeCode: resolution.universeCode,
    requestedUniverseCode: resolution.requestedUniverseCode,
    renderedUniverseCode: resolution.renderedUniverseCode,
    universeResolutionStatus: resolution.universeResolutionStatus,
    universeUnavailable: resolution.universeUnavailable,
    reason: resolution.reason,
  };
}

export function getUniverseLabel(code?: string | null) {
  const normalized = normalizeUniverseCode(code);
  return UNIVERSE_LABEL_MAP.get(normalized) ?? normalized;
}

export function getUniverseScope(code?: string | null): UniverseScope {
  const normalized = normalizeUniverseCode(code);
  return UNIVERSE_REGISTRY_MAP.get(normalized)?.scope ?? "CUSTOM";
}

export function isEnabledUniverseCode(code?: string | null) {
  const normalized = normalizeUniverseCode(code);
  return ENABLED_UNIVERSE_SET.has(normalized);
}

export function resolveServiceUniverseCode(
  input?: string | null,
): PrimaryServiceUniverseCode {
  const normalized = normalizeUniverseCode(input);

  if (PRIMARY_SERVICE_UNIVERSE_SET.has(normalized)) {
    return normalized;
  }

  return DEFAULT_UNIVERSE_CODE;
}

export function getEnabledUniverseRegistry() {
  return PUBLIC_UNIVERSE_REGISTRY.filter(isServiceExposedUniverse);
}

export function getHomeUniverseRegistry() {
  return PUBLIC_UNIVERSE_REGISTRY.filter(
    (u) => isServiceExposedUniverse(u) && u.homeEnabled,
  );
}

export function getSearchUniverseRegistry() {
  return PUBLIC_UNIVERSE_REGISTRY.filter(
    (u) => isServiceExposedUniverse(u) && u.searchEnabled,
  );
}

export function getRankingUniverseRegistry() {
  return PUBLIC_UNIVERSE_REGISTRY.filter(
    (u) => isServiceExposedUniverse(u) && u.rankingEnabled,
  );
}

export function getMapUniverseRegistry() {
  return PUBLIC_UNIVERSE_REGISTRY.filter(
    (u) => isServiceExposedUniverse(u) && u.mapEnabled,
  );
}

export const PUBLIC_UNIVERSE_OPTIONS: UniverseOption[] =
  getHomeUniverseRegistry().map((u) => ({
    code: u.code,
    label: u.label,
  }));

export const HOME_UNIVERSE_OPTIONS: UniverseOption[] =
  getHomeUniverseRegistry().map((u) => ({
    code: u.code,
    label: u.label,
  }));

export const SEARCH_UNIVERSE_OPTIONS: UniverseOption[] =
  getSearchUniverseRegistry().map((u) => ({
    code: u.code,
    label: u.label,
  }));

export const RANKING_UNIVERSE_OPTIONS: UniverseOption[] =
  getRankingUniverseRegistry().map((u) => ({
    code: u.code,
    label: u.label,
  }));

export const MAP_UNIVERSE_OPTIONS: UniverseOption[] =
  getMapUniverseRegistry().map((u) => ({
    code: u.code,
    label: u.label,
  }));

export function buildUniverseOption(code: string, label?: string): UniverseOption {
  const normalized = normalizeUniverseCode(code);
  return {
    code: normalized,
    label: label ?? getUniverseLabel(normalized),
  };
}
