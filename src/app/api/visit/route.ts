import { reserveVisitEvents } from "../../../lib/visits/eventWindow";
import { track } from "@vercel/analytics/server";
import { enabled, koreanDay, measurementDate } from "../../../lib/visits/model";
import { decode } from "../../../lib/visits/receive";

export const runtime = "nodejs";
const reply = (status: number) => new Response(null, {status, headers: {"Cache-Control": "no-store"}});

export async function POST(req: Request) {
  const today = koreanDay(Date.now());
  if (!enabled || process.env.VERCEL_ENV !== "production" ||
      today < koreanDay(Date.parse(measurementDate))) return reply(404);
  const origin = req.headers.get("origin");
  const url = new URL(req.url);
  // The SDK may read the current request URL, even with explicit headers.
  // Never call it from a search, detail page or URL carrying parameters.
  // NextURL normalizes the loopback address to localhost. Only accept that
  // alias for a local collector, never for a hosted analytics destination.
  const local = ["localhost", "127.0.0.1"].includes(url.hostname) &&
    origin === "http://127.0.0.1:" + url.port &&
    req.headers.get("host") === "127.0.0.1:" + url.port &&
    /^http:\/\/127\.0\.0\.1:\d+\/_vercel\/insights\/event$/.test(process.env.VERCEL_WEB_ANALYTICS_ENDPOINT ?? "");
  const site = ["https://www.koaptix.com", "https://koaptix.com"].includes(url.origin) &&
    origin === url.origin && req.headers.get("host") === url.host;
  if ((!local && !site) || req.url !== url.origin + "/api/visit" ||
      req.headers.get("dnt") === "1" || req.headers.get("sec-gpc") === "1" ||
      req.headers.has("referer") || req.headers.has("cookie") ||
      req.headers.get("content-type") !== "application/json") return reply(403);
  const length = Number(req.headers.get("content-length"));
  if (length < 1 || length > 768 || !Number.isInteger(length)) return reply(413);
  let events: ReturnType<typeof decode>;
  try {
    const raw = await req.text();
    if (raw.length > 768) return reply(413);
    events = decode(JSON.parse(raw), today);
    if (!events) return reply(400);
  } catch { return reply(400); }
  try {
    if (!reserveVisitEvents(events.length)) return reply(429);
    await Promise.all(events.map(({name, data}) => track(name, data, {
      flags: {},
      headers: { "user-agent": "KOAPTIX/1", "x-forwarded-for": "", cookie: "" },
    })));
    // The SDK does not provide a receipt from the dashboard.
    return reply(202);
  } catch { return reply(503); }
}
