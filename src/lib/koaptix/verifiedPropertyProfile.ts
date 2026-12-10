// Physical identity established from the service ID's original road address,
// the building register and the K-apt and REB identifiers as of 2026-11-14.
const profiles: Readonly<Record<string, { name: string; dong: string; lot: string; year: number }>> = {
  "296": { name: "한강타운", dong: "산천동", lot: "서울특별시 용산구 산천동 204", year: 2001 },
};

export function verifiedPropertyProfile(id: unknown, name: unknown) {
  const profile = Object.hasOwn(profiles, String(id)) ? profiles[String(id)] : undefined;
  return profile && profile.name === name ? profile : undefined;
}

export function withVerifiedPropertyProfile<T extends { complex_id?: unknown; apt_name_ko?: unknown }>(row: T) {
  const profile = verifiedPropertyProfile(row.complex_id, row.apt_name_ko);
  return profile ? { ...row, legal_dong_name: profile.dong, build_year: profile.year } : row;
}
