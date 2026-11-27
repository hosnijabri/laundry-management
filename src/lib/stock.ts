import "server-only";
import type { TenantDb } from "@/lib/db";
import { nameOf } from "@/i18n/config";

const PROCESSING = new Set(["WASHING", "DRY_CLEANING", "DRYING", "IRONING", "QC"]);

export type StockRow = {
  id: string;
  name: string;
  icon: string;
  workshop: string;
  received: number;
  handed: number;
  inShop: number;
  waiting: number;
  processing: number;
  onHold: number;
  ready: number;
};
type Counts = Omit<StockRow, "id" | "name" | "icon" | "workshop">;

/**
 * Garment stock per garment type, counted in pieces (a suit = 2), straight from order items:
 * received / handed over in the window, and what is in the shop right now split by stage.
 * `workshopId` filters on the workshop each item was sent to at intake.
 */
export async function loadStock(db: TenantDb, range: { start: Date; end: Date }, locale: string, workshopId?: string | null) {
  const ws = workshopId ? { workshopId } : {};
  const window = { gte: range.start, lt: range.end };
  const [types, received, handed, inShop] = await Promise.all([
    db.garmentType.findMany({ include: { workshop: true }, orderBy: [{ sortOrder: "asc" }, { nameEn: "asc" }] }),
    db.orderItem.groupBy({ by: ["garmentTypeId"], where: { ...ws, order: { receivedAt: window } }, _count: { _all: true } }),
    db.orderItem.groupBy({ by: ["garmentTypeId"], where: { ...ws, order: { collectedAt: window } }, _count: { _all: true } }),
    db.orderItem.groupBy({
      by: ["garmentTypeId", "currentStage", "onHold"],
      where: { ...ws, order: { collectedAt: null } },
      _count: { _all: true },
    }),
  ]);

  const empty = (): Counts => ({ received: 0, handed: 0, inShop: 0, waiting: 0, processing: 0, onHold: 0, ready: 0 });
  const by = new Map<string, Counts>();
  const at = (id: string) => by.get(id) ?? by.set(id, empty()).get(id)!;
  for (const r of received) at(r.garmentTypeId).received += r._count._all;
  for (const r of handed) at(r.garmentTypeId).handed += r._count._all;
  for (const r of inShop) {
    const c = at(r.garmentTypeId);
    const n = r._count._all;
    c.inShop += n;
    if (r.onHold) c.onHold += n;
    else if (r.currentStage === "READY") c.ready += n;
    else if (PROCESSING.has(r.currentStage)) c.processing += n;
    else c.waiting += n;
  }

  const rows: StockRow[] = types
    .map((t) => ({ id: t.id, name: nameOf(t, locale), icon: t.icon, workshop: nameOf(t.workshop, locale), ...(by.get(t.id) ?? empty()) }))
    // Keep a type when it moved or holds stock, or when it is an active type of the selected workshop.
    .filter((r, i) => r.received || r.handed || r.inShop || (types[i].active && (!workshopId || types[i].workshopId === workshopId)))
    .sort((a, b) => b.inShop - a.inShop || b.received - a.received);

  const totals = rows.reduce(
    (a, r) => {
      for (const k of Object.keys(a) as (keyof Counts)[]) a[k] += r[k];
      return a;
    },
    empty(),
  );
  return { rows, totals };
}
