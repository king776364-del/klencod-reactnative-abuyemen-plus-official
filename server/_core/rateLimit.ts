/**
 * Tiny in-memory sliding-window limiter. Good enough for a single server process;
 * put a shared store (Redis) behind it if you ever run several instances.
 */
const buckets = new Map<string, number[]>();

export function allowAction(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const recent = (buckets.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= max) {
    buckets.set(key, recent);
    return false;
  }
  recent.push(now);
  buckets.set(key, recent);
  return true;
}

// Drop idle buckets so the map cannot grow forever.
setInterval(() => {
  const now = Date.now();
  for (const [key, times] of buckets) {
    if (times.every((t) => now - t > 10 * 60_000)) buckets.delete(key);
  }
}, 5 * 60_000).unref?.();
