const SHOP_OFFSET_MS = 3600_000; // Tunisia: UTC+1 all year.

/** Counts per [weekday][hour] in shop time. Row 0 is Monday, row 6 Sunday. */
export function heatGrid(dates: Date[]): number[][] {
  const grid = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
  for (const d of dates) {
    const local = new Date(d.getTime() + SHOP_OFFSET_MS);
    grid[(local.getUTCDay() + 6) % 7][local.getUTCHours()]++;
  }
  return grid;
}
