// shortcut: in-memory per server instance, like the PIN lockout; move to the DB/Redis when running several instances.
const hits = new Map<string, { n: number; until: number }>();

/** Counts one attempt for `key`; true once more than `max` happened within `windowMs`. */
export function overLimit(key: string, max: number, windowMs: number, now = Date.now()): boolean {
  const h = hits.get(key);
  if (!h || h.until <= now) {
    hits.set(key, { n: 1, until: now + windowMs });
    return false;
  }
  h.n += 1;
  return h.n > max;
}
