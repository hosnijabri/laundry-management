// Pure business rules (spec §6). No DB, no framework: unit-tested in tests/rules.test.ts.
// Money is handled as integer millimes (1 TND = 1000 millimes) so arithmetic is exact;
// the database stores Decimal(10,3).

export const STAGES = [
  "WAITING",
  "WASHING",
  "DRY_CLEANING",
  "DRYING",
  "IRONING",
  "QC",
  "READY",
  "COLLECTED",
] as const;
export type Stage = (typeof STAGES)[number];

export const SERVICE_CODES = ["WASH_IRON", "DRY_CLEAN", "IRON_ONLY", "WASH_FOLD"] as const;
export type ServiceCode = (typeof SERVICE_CODES)[number];

export const SERVICE_ROUTES: Record<ServiceCode, Stage[]> = {
  WASH_IRON: ["WAITING", "WASHING", "DRYING", "IRONING", "QC", "READY"],
  DRY_CLEAN: ["WAITING", "DRY_CLEANING", "IRONING", "QC", "READY"],
  IRON_ONLY: ["WAITING", "IRONING", "QC", "READY"],
  WASH_FOLD: ["WAITING", "WASHING", "DRYING", "QC", "READY"],
};

/** Stages a workshop device can be "stationed" at. */
export const STATIONS = ["WASHING", "DRY_CLEANING", "DRYING", "IRONING", "QC"] as const;

export const COLOURS: Record<string, string> = {
  white: "#ffffff",
  black: "#1b1b1b",
  grey: "#8a8f93",
  navy: "#1f2f5c",
  blue: "#2b5fb3",
  beige: "#d8c3a0",
  brown: "#6b4628",
  red: "#b3302a",
  green: "#2f7d4a",
  pink: "#e59bb4",
  yellow: "#e8c33a",
  multi: "linear-gradient(90deg,#e04,#fb0,#09c)",
};
export const CONDITIONS = ["stain", "tear", "missing_button", "faded", "delicate"] as const;
export const INSTRUCTIONS = ["no_starch", "hang", "fold", "low_heat", "hand_wash"] as const;

export class RuleError extends Error {
  constructor(public code: string) {
    super(code);
  }
}

// ---------- money ----------

export function toMillimes(v: string | number | { toString(): string }): number {
  const n = typeof v === "number" ? v : Number(v.toString());
  return Math.round(n * 1000);
}
export function fromMillimes(m: number): string {
  return (m / 1000).toFixed(3);
}
export function formatMoney(v: string | number | { toString(): string }): string {
  return fromMillimes(toMillimes(v));
}

/** Rule 3: priceSnapshot = price × service multiplier × (express ? 1.5 : 1), rounded to the millime. */
export function itemPriceMillimes(amount: number, multiplier: number, express: boolean): number {
  const mult = Math.round(multiplier * 1000); // thousandths
  return Math.round((amount * mult * (express ? 3 : 2)) / 2000);
}

/** Split a multi-piece price by shares; the last piece absorbs rounding so the sum is exact. */
export function splitByShares(total: number, shares: number[]): number[] {
  if (shares.length === 0) return [];
  const sum = shares.reduce((a, s) => a + s, 0) || 1;
  const parts = shares.map((s) => Math.round((total * s) / sum));
  parts[parts.length - 1] = total - parts.slice(0, -1).reduce((a, p) => a + p, 0);
  return parts;
}

// ---------- codes, dates, phones ----------

/** Rule 2: `${orderNumber}-${seq padded to 2}`. */
export function garmentCode(orderNumber: number, itemSeq: number): string {
  return `${orderNumber}-${String(itemSeq).padStart(2, "0")}`;
}

/** Rule 5: due = received + 48h (24h express). */
export function defaultDueAt(receivedAt: Date, express: boolean): Date {
  return new Date(receivedAt.getTime() + (express ? 24 : 48) * 3600_000);
}

/** Rule 12: Tunisian 8-digit numbers, stored as digits. Accepts +216 / 00216 prefixes and spaces. */
export function normalizePhone(input: string): string | null {
  let d = input.replace(/\D/g, "");
  if (d.length === 13 && d.startsWith("00216")) d = d.slice(5);
  else if (d.length === 11 && d.startsWith("216")) d = d.slice(3);
  return /^[2-9]\d{7}$/.test(d) ? d : null;
}

export function whatsappLink(phone: string, text: string): string {
  return `https://wa.me/216${phone}?text=${encodeURIComponent(text)}`;
}

export function fillTemplate(tpl: string, vars: Record<string, string | number>): string {
  return tpl.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}

// ---------- search ----------

export type SearchQuery =
  | { kind: "garment"; code: string; orderNumber: number }
  | { kind: "order"; orderNumber: number; raw: string }
  | { kind: "track"; token: string }
  | { kind: "phone"; phone: string }
  | { kind: "none" };

/** Rule 11: `1001-3`/`1001-03` → garment, `1001` → order (or paper ticket), 8+ digits → phone, a tracking link → its order. */
export function parseSearch(q: string): SearchQuery {
  // The ticket's QR (paper or on the customer's phone) holds the tracking link.
  const tr = /\/t\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i.exec(q);
  if (tr) return { kind: "track", token: tr[1].toLowerCase() };
  const s = q.trim().replace(/\s+/g, "");
  const g = /^(\d{1,7})[-/.](\d{1,3})$/.exec(s);
  if (g) {
    const n = Number(g[1]);
    return { kind: "garment", code: garmentCode(n, Number(g[2])), orderNumber: n };
  }
  const digits = s.replace(/^\+/, "");
  if (/^\d{8,}$/.test(digits)) {
    const phone = normalizePhone(digits);
    return phone ? { kind: "phone", phone } : { kind: "none" };
  }
  if (/^\d{1,7}$/.test(s)) return { kind: "order", orderNumber: Number(s), raw: s };
  return { kind: "none" };
}

// ---------- stages ----------

export function routeFor(code: string, route?: Stage[]): Stage[] {
  return route && route.length ? route : SERVICE_ROUTES[code as ServiceCode] ?? SERVICE_ROUTES.WASH_IRON;
}

export function nextStage(route: Stage[], current: Stage): Stage | null {
  const i = route.indexOf(current);
  return i >= 0 && i < route.length - 1 ? route[i + 1] : null;
}

export function prevStage(route: Stage[], current: Stage): Stage | null {
  const i = route.indexOf(current);
  return i > 0 ? route[i - 1] : null;
}

/** First processing stage after WAITING (where a "retry" sends an item back). */
export function firstProcessingStage(route: Stage[]): Stage {
  return route[1] ?? route[0];
}

/**
 * Rule 6: the only legal moves are one step forward along the route, or one step back from QC (QC fail).
 * READY is reached only through the ready gate (rule 8), never by a single-item move.
 */
export function assertMoveAllowed(item: { route: Stage[]; currentStage: Stage; onHold: boolean }, to: Stage): void {
  if (item.onHold) throw new RuleError("item_on_hold");
  if (item.currentStage === "READY" || item.currentStage === "COLLECTED") throw new RuleError("item_finished");
  if (to === "READY" || to === "COLLECTED") throw new RuleError("use_ready_gate");
  const next = nextStage(item.route, item.currentStage);
  if (to === next) return;
  if (item.currentStage === "QC" && to === prevStage(item.route, "QC")) return;
  throw new RuleError("invalid_stage_move");
}

export const UNDO_WINDOW_MS = 10_000;

/** Rule 7: same user within 10 s; OWNER can revert any move. */
export function canUndo(
  event: { userId: string; createdAt: Date; undoneAt: Date | null },
  user: { id: string; role: string },
  now: Date,
): boolean {
  if (event.undoneAt) return false;
  if (user.role === "OWNER") return true;
  return event.userId === user.id && now.getTime() - event.createdAt.getTime() <= UNDO_WINDOW_MS;
}

/** Rule 8: every item at QC and none on hold. */
export function canMarkReady(items: { currentStage: Stage; onHold: boolean }[]): boolean {
  return items.length > 0 && items.every((i) => i.currentStage === "QC" && !i.onHold);
}

export const RACK_SLOT_RE = /^[A-Z]{1,2}-?\d{1,3}$/;
export function normalizeRackSlot(input: string): string | null {
  const s = input.trim().toUpperCase().replace(/\s+/g, "");
  if (!RACK_SLOT_RE.test(s)) return null;
  return s.includes("-") ? s : s.replace(/^([A-Z]+)/, "$1-");
}

// ---------- status ----------

export type OrderStatus = "IN_PROGRESS" | "ON_HOLD" | "READY" | "COLLECTED";

/** Rule 13. */
export function deriveStatus(o: { readyAt: Date | null; collectedAt: Date | null; items: { onHold: boolean }[] }): OrderStatus {
  if (o.collectedAt) return "COLLECTED";
  if (o.readyAt) return "READY";
  if (o.items.some((i) => i.onHold)) return "ON_HOLD";
  return "IN_PROGRESS";
}

export function isLate(o: { dueAt: Date; readyAt: Date | null; collectedAt: Date | null }, now: Date): boolean {
  return !o.readyAt && !o.collectedAt && o.dueAt.getTime() < now.getTime();
}

/** Rule 4. */
export function inspectionOk(inspected: boolean, items: { conditions: string[] }[]): boolean {
  return inspected || items.some((i) => i.conditions.length > 0);
}

// ---------- time (Tunisia, UTC+1, no DST) ----------
// shortcut: fixed +01:00 offset; move to a per-tenant IANA zone when selling outside Tunisia.
const TZ_OFFSET_MS = 3600_000;

export function startOfLocalDay(d: Date): Date {
  const local = d.getTime() + TZ_OFFSET_MS;
  return new Date(local - (local % 86_400_000) - TZ_OFFSET_MS);
}
export function localDateKey(d: Date): string {
  return new Date(d.getTime() + TZ_OFFSET_MS).toISOString().slice(0, 10);
}
export function parseLocalDate(key: string): Date {
  return new Date(new Date(`${key}T00:00:00Z`).getTime() - TZ_OFFSET_MS);
}

/** Workshop board tabs (spec §7.5). */
export const WORKSHOP_TABS = ["WAITING", "WASHING", "DRY_CLEANING", "DRYING", "IRONING", "QC", "ON_HOLD", "READY"] as const;
export type WorkshopTab = (typeof WORKSHOP_TABS)[number];
