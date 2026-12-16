import type { NextRequest } from "next/server";
import { getHomeRankDate } from "./queries";

type Entry = { fingerprint: string; scope: string; body: string; headers: Headers; size: number };
type Stamp = Record<string, unknown>;
const cache = new Map<string, Entry>();
const maxBytes = 8 * 1024 * 1024;
let bytes = 0;

function fingerprint(row: Stamp) {
  const fields = [row.universe_code, row.generation_id, row.publication_event_id, row.publication_version, row.snapshot_date, row.published_at];
  return fields.every(value => value !== undefined && value !== null && value !== "") ? JSON.stringify(fields) : null;
}

function drop(key: string) {
  const entry = cache.get(key);
  if (entry) bytes -= entry.size;
  cache.delete(key);
}

export async function readPublicResponse(request: NextRequest, read: (r: NextRequest) => Promise<Response>) {
  const url = request.nextUrl;
  const key = url.pathname + url.search;
  if (key.length > 512) return read(request);
  const entry = cache.get(key);
  if (entry) {
    const current = await getHomeRankDate(entry.scope).catch(() => null);
    if (current && fingerprint(current) === entry.fingerprint) return new Response(entry.body, { headers: entry.headers });
    drop(key);
  }
  const response = await read(request);
  if (!response.ok) return response;
  const body = await response.clone().text();
  const size = Buffer.byteLength(body);
  if (size > 1024 * 1024) return response;
  const row = JSON.parse(body);
  if (!row || row.publishedTotalKrw === null || row.ok === false || row.partial || row.degraded || row.fallbackUsed ||
      row.globalItems?.length || row.requestedUniverseCode !== row.renderedUniverseCode) return response;
  const scope = row.universe_code ?? row.renderedUniverseCode;
  const stamp = fingerprint({ ...row, universe_code: scope });
  if (!stamp || typeof scope !== "string") return response;
  drop(key);
  while (cache.size >= 64 || bytes + size > maxBytes) drop(cache.keys().next().value!);
  cache.set(key, { fingerprint: stamp, scope, body, headers: new Headers(response.headers), size });
  bytes += size;
  return response;
}
