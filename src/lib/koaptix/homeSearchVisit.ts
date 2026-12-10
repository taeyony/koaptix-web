const KEY = "koaptix:home-search-visit:v1";
const PARAM = "homeVisit";

export type HomeSearchVisit = {
  token: string;
  complexId: string;
  scope: string;
  home: string;
  query: string;
  mode: "rank" | "sales";
  region: string;
  expanded: boolean;
  pageY: number;
  listY: number;
};

export function validHomeSearchVisitToken(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value);
}

function savedVisits(): HomeSearchVisit[] {
  try {
    const value: unknown = JSON.parse(sessionStorage.getItem(KEY) ?? "[]");
    return Array.isArray(value) ? value.filter(validVisit) : [];
  } catch { return []; }
}

function validVisit(value: unknown): value is HomeSearchVisit {
  if (!value || typeof value !== "object") return false;
  const v = value as Partial<HomeSearchVisit>;
  if (!validHomeSearchVisitToken(v.token) || typeof v.home !== "string") return false;
  try {
    const home = new URL(v.home, location.origin);
    if (home.origin !== location.origin || home.pathname !== "/") return false;
  } catch { return false; }
  return typeof v.query === "string" && typeof v.region === "string" && typeof v.scope === "string" &&
    typeof v.complexId === "string" && (v.mode === "rank" || v.mode === "sales") &&
    typeof v.expanded === "boolean" && Number.isFinite(v.pageY) && Number.isFinite(v.listY);
}

/** Keep the search on its own browser history entry. The tab copy supports the explicit return link. */
export function rememberHomeSearch(fields: Omit<HomeSearchVisit, "home" | "token" | "pageY">) {
  const token = crypto.randomUUID();
  const visit: HomeSearchVisit = {
    ...fields, home: location.pathname + location.search + location.hash, token, pageY: window.scrollY,
  };
  try { history.replaceState({ ...history.state, [KEY]: visit }, ""); } catch { /* Navigation still works. */ }
  try {
    sessionStorage.setItem(KEY, JSON.stringify([...savedVisits().slice(-15), visit]));
    return token;
  } catch { return null; }
}

export function homeSearchReturnHref(token: string, complexId: string) {
  const visit = savedVisits().find(v => v.token === token && v.complexId === complexId);
  if (!visit) return null;
  const home = new URL(visit.home, location.origin);
  home.searchParams.set(PARAM, token);
  return home.pathname + home.search + home.hash;
}

export function takeHomeSearchVisit(scope: string): HomeSearchVisit | null {
  const url = new URL(location.href);
  const token = url.searchParams.get(PARAM);
  const saved: unknown = token ? savedVisits().find(v => v.token === token) : history.state?.[KEY];
  if (!validVisit(saved) || saved.scope !== scope) return null;
  url.searchParams.delete(PARAM);
  if (url.pathname + url.search + url.hash !== saved.home) return null;
  const state = { ...history.state };
  delete state[KEY];
  try { history.replaceState(state, "", saved.home); } catch { /* The search can still be restored. */ }
  return saved;
}
