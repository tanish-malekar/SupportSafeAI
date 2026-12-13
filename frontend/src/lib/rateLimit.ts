// Sliding-window limits per signed-in user. Counts live in the server instance's memory, so this
// protects the free provider quotas from bursts; it is not an exact global quota.
const WINDOWS = [
  { ms: 60_000, max: 8 },
  { ms: 86_400_000, max: 100 },
];
const hits = new Map<string, number[]>();

/** Returns 0 when the request is allowed, else the seconds to wait. */
export function rateLimit(key: string, now = Date.now()): number {
  const day = WINDOWS[WINDOWS.length - 1].ms;
  const recent = (hits.get(key) ?? []).filter((t) => now - t < day);
  for (const { ms, max } of WINDOWS) {
    const inWindow = recent.filter((t) => now - t < ms);
    if (inWindow.length >= max) {
      hits.set(key, recent);
      return Math.ceil((inWindow[inWindow.length - max] + ms - now) / 1000);
    }
  }
  recent.push(now);
  hits.delete(key);
  hits.set(key, recent);
  // Bound memory: forget the least recently active users.
  if (hits.size > 5000) hits.delete(hits.keys().next().value as string);
  return 0;
}
