// Team bonus game: pure rules (no DB), unit-tested in tests/bonus.test.ts.
// Points come from work the app already records; the owner sets how much each kind of work is worth.

export const BONUS_ACTIONS = ["move", "order", "collect", "delivery", "payment", "message"] as const;
export type BonusAction = (typeof BONUS_ACTIONS)[number];
export type BonusPeriod = "week" | "month";

export type BonusRules = {
  points: Record<BonusAction, number>;
  /** Prize for the winner of a period, in TND ("20.000"). */
  prize: string;
  period: BonusPeriod;
  /** Staff may see the leaderboard (points only, never money details). */
  visibleToStaff: boolean;
};

export const DEFAULT_BONUS: BonusRules = {
  points: { move: 1, order: 3, collect: 2, delivery: 5, payment: 1, message: 1 },
  prize: "20.000",
  period: "week",
  visibleToStaff: true,
};

/** Stored JSON over the defaults, so a missing or bad key never breaks the page. */
export function bonusRules(json: unknown): BonusRules {
  const j = (json && typeof json === "object" ? json : {}) as Partial<BonusRules>;
  const points = { ...DEFAULT_BONUS.points };
  for (const a of BONUS_ACTIONS) {
    const v = j.points?.[a];
    if (Number.isInteger(v) && v! >= 0 && v! <= 100) points[a] = v!;
  }
  return {
    points,
    prize: typeof j.prize === "string" && /^\d{1,7}(\.\d{1,3})?$/.test(j.prize) ? j.prize : DEFAULT_BONUS.prize,
    period: j.period === "month" ? "month" : j.period === "week" ? "week" : DEFAULT_BONUS.period,
    visibleToStaff: typeof j.visibleToStaff === "boolean" ? j.visibleToStaff : DEFAULT_BONUS.visibleToStaff,
  };
}

export type Counts = Partial<Record<BonusAction, number>>;

export function score(counts: Counts, rules: BonusRules): number {
  return BONUS_ACTIONS.reduce((sum, a) => sum + (counts[a] ?? 0) * rules.points[a], 0);
}

/** Highest points first; equal points share a place (1, 2, 2, 4). Ties are listed by name. */
export function rank<T extends { name: string; counts: Counts }>(rows: T[], rules: BonusRules) {
  const scored = rows
    .map((r) => ({ ...r, points: score(r.counts, rules) }))
    .sort((a, b) => b.points - a.points || a.name.localeCompare(b.name));
  let place = 0;
  return scored.map((r, i) => {
    if (i === 0 || scored[i - 1].points !== r.points) place = i + 1;
    return { ...r, place };
  });
}

const SHOP_OFFSET_MS = 3600_000; // Tunisia is UTC+1 all year (no DST), same as /api/capacity.

/**
 * The game period containing `now`, shifted by `offset` periods (-1 = the previous one).
 * Weeks start on Monday. Returned as UTC instants of the shop's local midnight.
 */
export function periodRange(period: BonusPeriod, now: Date, offset = 0): { start: Date; end: Date } {
  const local = new Date(now.getTime() + SHOP_OFFSET_MS);
  const y = local.getUTCFullYear();
  const m = local.getUTCMonth();
  const d = local.getUTCDate();
  let start: number;
  let end: number;
  if (period === "month") {
    start = Date.UTC(y, m + offset, 1);
    end = Date.UTC(y, m + offset + 1, 1);
  } else {
    const monday = d - ((local.getUTCDay() + 6) % 7);
    start = Date.UTC(y, m, monday + 7 * offset);
    end = Date.UTC(y, m, monday + 7 * offset + 7);
  }
  return { start: new Date(start - SHOP_OFFSET_MS), end: new Date(end - SHOP_OFFSET_MS) };
}
