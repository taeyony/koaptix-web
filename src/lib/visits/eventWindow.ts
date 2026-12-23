// One rolling budget per Node runtime. Never store a request, IP or client key.
// More workers or a cold start mean more budgets. This is not a team spend cap.
export const WINDOW_MS = 60_000;
export const EVENT_LIMIT = 60;

export function createVisitWindow(now: () => number = () => performance.now()) {
  const accepted: number[] = [];
  return (count: number): boolean => {
    if (!Number.isSafeInteger(count) || count < 1 || count > EVENT_LIMIT) return false;
    const t = now();
    if (!Number.isFinite(t) || t < 0 || (accepted.length && t < accepted[accepted.length - 1])) {
      throw new Error("VISIT_CLOCK");
    }
    while (accepted.length && accepted[0] <= t - WINDOW_MS) accepted.shift();
    if (accepted.length + count > EVENT_LIMIT) return false;
    // Synchronous and all-or-nothing, before any asynchronous SDK work.
    // Failed deliveries also consume their reservation.
    for (let i = 0; i < count; i++) accepted.push(t);
    return true;
  };
}

type Runtime = typeof globalThis & {
  __koaptixVisitWindowV1?: ReturnType<typeof createVisitWindow>;
};
export function reserveVisitEvents(count: number) {
  const runtime = globalThis as Runtime;
  const reserve = runtime.__koaptixVisitWindowV1 ??= createVisitWindow();
  return reserve(count);
}
