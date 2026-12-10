import type { SupabaseClient } from "@supabase/supabase-js";
import type { KoaptixPublicationSelectionIdentity } from "./currentness";

export async function getPublicationTotals(db: SupabaseClient, board: KoaptixPublicationSelectionIdentity) {
  const national = board.universe_code === "KOREA_ALL";
  const view = national ? "v_koaptix_latest_global_rank_board_published" : "v_koaptix_latest_board_read_model_published";
  const pageSize = 1000;
  async function page(start: number, exact: boolean) {
    let query = db.from(view).select("complex_id,amount:market_cap_krw::text", exact ? { count: "exact" } : {})
      .eq("generation_id", board.generation_id).eq("publication_version", board.publication_version)
      .eq("publication_event_id", board.publication_event_id).eq("snapshot_date", board.snapshot_date)
      .eq("universe_code", board.universe_code);
    if (!national) query = query.eq("surface_code", "UNIVERSE_SERVICE");
    const result = await query.order("complex_id").range(start, start + pageSize - 1);
    if (result.error || !result.data) throw new Error("Publication totals unavailable");
    return result;
  }

  const first = await page(0, true);
  const count = first.count;
  if (count === null || !Number.isSafeInteger(count) || count <= 0) throw new Error("Missing publication population");
  let total = BigInt(0);
  const ids = new Set<number>();
  function add(rows: NonNullable<typeof first.data>, offset: number) {
    if (rows.length !== Math.min(pageSize, count! - offset)) throw new Error("Incomplete publication page");
    for (const { complex_id, amount } of rows) {
      const id = Number(complex_id);
      if (!Number.isSafeInteger(id) || id <= 0 || ids.has(id) || typeof amount !== "string" || !/^[1-9]\d*$/.test(amount))
        throw new Error("Invalid publication row");
      ids.add(id);
      total += BigInt(amount);
    }
  }
  add(first.data!, 0);
  for (let start = pageSize; start < count; start += 3 * pageSize) {
    const offsets = [start, start + pageSize, start + 2 * pageSize].filter(i => i < count);
    const pages = await Promise.all(offsets.map(i => page(i, false)));
    pages.forEach((result, i) => add(result.data!, offsets[i]));
  }
  return { publishedCount: count, publishedTotalKrw: total <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(total) : total.toString() };
}
