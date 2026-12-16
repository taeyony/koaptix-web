/** The page and its public JSON marker receive the same ID during next build. */
export const installedRelease = process.env.NEXT_PUBLIC_KOAPTIX_RELEASE;
export const releaseChanged = "koaptix:site-release";
let pending: Promise<string | null> | undefined;
let checkedAt = -Infinity;
let latest: string | null = null;

// The root layout also wraps notFound() and same-URL error boundaries.
export function isPublicationPaused() {
  return document.querySelector("[data-publication-paused]") !== null;
}

export function checkSiteRelease(force = false): Promise<string | null> {
  if (pending) return pending;
  if (!installedRelease || document.hidden || !navigator.onLine) return Promise.resolve(null);
  if (!force && Date.now() - checkedAt < 60_000) return Promise.resolve(latest);
  checkedAt = Date.now();
  pending = (async () => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 6_000);
    try {
      const response = await fetch("/koaptix-release.json", {
        cache: "no-cache", credentials: "omit", redirect: "error", signal: controller.signal,
      });
      if (!response.ok) return null;
      const id: unknown = (await response.json())?.release;
      if (typeof id !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return null;
      if (id !== latest) {
        latest = id;
        window.dispatchEvent(new CustomEvent(releaseChanged, { detail: id }));
      }
      return id;
    } catch {
      return null;
    } finally {
      window.clearTimeout(timer);
    }
  })().finally(() => { pending = undefined; });
  return pending;
}
