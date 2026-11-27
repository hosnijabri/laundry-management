import { type NextRequest } from "next/server";
import { tenantDb } from "@/lib/db";
import { requireApi } from "@/lib/session";
import { firstName } from "@/lib/format";
import { WORKSHOP_TABS, isLate, type WorkshopTab } from "@/lib/rules";


type Tab = WorkshopTab;

/** Workshop board: garment counts per tab and the orders in the selected tab (express first, then due date). */
export async function GET(req: NextRequest) {
  const user = await requireApi("garment.move");
  if (user instanceof Response) return user;
  const param = req.nextUrl.searchParams.get("tab") ?? "WAITING";
  const tab: Tab = (WORKSHOP_TABS as readonly string[]).includes(param) ? (param as Tab) : "WAITING";

  // A worker tied to one workshop only sees (and counts) that workshop's items.
  const mine = user.workshopId ? { workshopId: user.workshopId } : undefined;
  const orders = await tenantDb(user.tenantId).order.findMany({
    where: { collectedAt: null, ...(mine ? { items: { some: mine } } : {}) },
    select: {
      id: true,
      orderNumber: true,
      dueAt: true,
      readyAt: true,
      collectedAt: true,
      express: true,
      rackSlot: true,
      customer: { select: { name: true } },
      items: { where: mine, select: { currentStage: true, onHold: true } },
    },
  });

  const counts = Object.fromEntries(WORKSHOP_TABS.map((t) => [t, 0])) as Record<Tab, number>;
  for (const o of orders)
    for (const i of o.items) {
      if (i.onHold) counts.ON_HOLD++;
      else if (i.currentStage in counts) counts[i.currentStage as Tab]++;
    }

  const now = new Date();
  const inTab = (o: (typeof orders)[number]) =>
    tab === "READY"
      ? o.items.filter((i) => i.currentStage === "READY").length
      : tab === "ON_HOLD"
        ? o.items.filter((i) => i.onHold).length
        : o.readyAt
          ? 0
          : o.items.filter((i) => !i.onHold && i.currentStage === tab).length;

  const list = orders
    .map((o) => ({ o, n: inTab(o) }))
    .filter((x) => x.n > 0)
    .sort((a, b) => Number(b.o.express) - Number(a.o.express) || a.o.dueAt.getTime() - b.o.dueAt.getTime())
    .map(({ o, n }) => ({
      id: o.id,
      orderNumber: o.orderNumber,
      customer: firstName(o.customer.name),
      itemCount: o.items.length,
      inTab: n,
      atQc: o.items.filter((i) => i.currentStage === "QC").length,
      dueAt: o.dueAt,
      express: o.express,
      late: isLate(o, now),
      rackSlot: o.rackSlot,
    }));

  return Response.json({ counts, orders: list });
}
