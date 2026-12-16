import type { SupabaseClient } from "@supabase/supabase-js";
import type { KoaptixPublicationSelectionIdentity } from "./currentness";

export async function getPublicationTotals(db: SupabaseClient, board: KoaptixPublicationSelectionIdentity) {
  const national = board.universe_code === "KOREA_ALL";
  const view = national ? "v_koaptix_latest_global_rank_board_published" : "v_koaptix_latest_board_read_model_published";
  const pageSize = 1000;
  const edition = {
    generation_id: board.generation_id, publication_version: board.publication_version,
    publication_event_id: board.publication_event_id, snapshot_date: board.snapshot_date,
    universe_code: board.universe_code,
  };

  async function page(start: number, count?: number) {
    try {
      let query = db.from(view).select("complex_id,amount:market_cap_krw::text", start === 0 ? { count: "exact" } : {})
        .match(edition);
      if (!national) query = query.eq("surface_code", "UNIVERSE_SERVICE");
      const result = await query.order("complex_id").range(start, start + pageSize - 1)
        .abortSignal(AbortSignal.timeout(3000));
      const size = count ?? result.count;
      if (result.error || !size || !Number.isSafeInteger(size) || size <= 0 ||
          result.data?.length !== Math.min(pageSize, size - start)) return null;
      let subtotal = BigInt(0);
      let first = 0, last = 0;
      for (const { complex_id, amount } of result.data) {
        const id = Number(complex_id);
        if (!Number.isSafeInteger(id) || id <= last || typeof amount !== "string" || !/^[1-9]\d*$/.test(amount)) return null;
        if (!first) first = id;
        last = id;
        subtotal += BigInt(amount);
      }
      return { size, first, last, subtotal };
    } catch {
      return null;
    }
  }

  // A failed first page loses its count too. Recover only the count of the same publication.
  async function publishedCount() {
    try {
      const { data, error } = await db.from("v_koaptix_latest_board_publication_currentness")
        .select("row_count").match(edition).eq("surface_code", national ? "GLOBAL_LATEST" : "UNIVERSE_SERVICE")
        .abortSignal(AbortSignal.timeout(1000)).maybeSingle();
      const size = Number(data?.row_count);
      return !error && Number.isSafeInteger(size) && size > 0 ? size : null;
    } catch {
      return null;
    }
  }

  const first = await page(0) ?? await page(0);
  if (!first) return { publishedCount: await publishedCount(), publishedTotalKrw: null };
  let { subtotal: total, last } = first;
  const count = first.size;
  for (let start = pageSize; start < count; start += 3 * pageSize) {
    const offsets = [start, start + pageSize, start + 2 * pageSize].filter(i => i < count);
    const pages = await Promise.all(offsets.map(i => page(i, count)));
    for (const [i, original] of pages.entries()) {
      // Validate in sorted order. Never add a failed attempt or refetch a successful sibling.
      const part = original && original.first > last ? original : await page(offsets[i], count);
      if (!part || part.first <= last) return { publishedCount: count, publishedTotalKrw: null };
      total += part.subtotal;
      last = part.last;
    }
  }
  return { publishedCount: count, publishedTotalKrw: total <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(total) : total.toString() };
}
