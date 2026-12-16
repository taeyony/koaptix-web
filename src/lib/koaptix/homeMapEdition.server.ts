import "server-only";
import { getHomeRankDate } from "./queries";

export type HomeMapEdition = {snapshotDate: string; publishedAt: string};
export async function readHomeMapEdition(scope: string): Promise<HomeMapEdition | null> {
  try {
    // Only the live board needs the current dates. Editorial cards use the published article.
    const rank = await getHomeRankDate(scope);
    return rank ? { snapshotDate: rank.snapshot_date, publishedAt: rank.published_at } : null;
  } catch { return null; }
}

