import { parseLocalDate, startOfLocalDay } from "@/lib/rules";

export const DAY = 86_400_000;
export const PERIODS = ["today", "7d", "30d", "custom"] as const;
export type Period = (typeof PERIODS)[number];

/** Report window from ?period=today|7d|30d|custom(&from&to), in shop-local days. Default: last 7 days. */
export function periodRange(params: URLSearchParams, now: Date): { start: Date; end: Date } {
  const today = startOfLocalDay(now);
  const period = params.get("period") ?? "7d";
  if (period === "today") return { start: today, end: new Date(today.getTime() + DAY) };
  if (period === "30d") return { start: new Date(today.getTime() - 29 * DAY), end: new Date(today.getTime() + DAY) };
  if (period === "custom") {
    const from = params.get("from");
    const to = params.get("to");
    if (from && to && /^\d{4}-\d{2}-\d{2}$/.test(from) && /^\d{4}-\d{2}-\d{2}$/.test(to)) {
      const start = parseLocalDate(from);
      const end = new Date(parseLocalDate(to).getTime() + DAY);
      if (end > start && end.getTime() - start.getTime() <= 366 * DAY) return { start, end };
    }
  }
  return { start: new Date(today.getTime() - 6 * DAY), end: new Date(today.getTime() + DAY) };
}
