import "server-only";
import { createServerSupabase, getHomeRankDate } from "./queries";

type Edition = NonNullable<Awaited<ReturnType<typeof getHomeRankDate>>>;
export type DirectoryPrice = { id: string; rank: number; name: string; district: string; districtCode?: string; dong: string; krw: number };
let cached: { key: string; rows: Promise<DirectoryPrice[]> } | undefined;

async function readAll(edition: Edition) {
  const db = createServerSupabase();
  const size = 1000;
  const rows: DirectoryPrice[] = [];
  const ids = new Set<string>();
  let count = 0;
  do {
    const offset = rows.length;
    const page = await db.from("v_koaptix_latest_global_rank_board_published")
      .select("complex_id,apt_name_ko,sigungu_name,sigungu_code,legal_dong_name,rank_all,market_cap_krw", offset === 0 ? { count: "exact" } : {})
      .eq("universe_code", "KOREA_ALL").eq("generation_id", edition.generation_id)
      .eq("publication_version", edition.publication_version).eq("publication_event_id", edition.publication_event_id)
      .eq("snapshot_date", edition.snapshot_date).order("rank_all").order("complex_id").range(offset, offset + size - 1);
    if (offset === 0) count = page.count ?? 0;
    if (page.error || !page.data || !Number.isSafeInteger(count) || count < 1 || page.data.length !== Math.min(size, count - offset)) throw Error("Incomplete public directory");
    for (const r of page.data) {
      const id = String(r.complex_id), rank = Number(r.rank_all), krw = Number(r.market_cap_krw);
      if (!/^[1-9]\d*$/.test(id) || ids.has(id) || !Number.isSafeInteger(rank) || rank < 1 || !Number.isSafeInteger(krw) || krw <= 0 || !r.apt_name_ko?.trim()) throw Error("Invalid public directory row");
      ids.add(id);
      rows.push({ id, rank, krw, name: r.apt_name_ko, district: r.sigungu_name ?? "", districtCode: r.sigungu_code == null ? undefined : String(r.sigungu_code), dong: r.legal_dong_name ?? "" });
    }
  } while (rows.length < count);
  return rows;
}

export async function getCurrentDirectory() {
  try {
    const edition = await getHomeRankDate("KOREA_ALL");
    if (!edition) return null;
    const key = [edition.generation_id, edition.publication_version, edition.publication_event_id, edition.snapshot_date].join("/");
    if (cached?.key !== key) {
      cached = { key, rows: readAll(edition).catch(error => {
        if (cached?.key === key) cached = undefined;
        throw error;
      }) };
    }
    return { edition, date: edition.snapshot_date, rows: await cached.rows };
  } catch { return null; }
}
