import { type NextRequest } from "next/server";
import { tenantDb } from "@/lib/db";
import { requireApi } from "@/lib/session";
import { parseSearch } from "@/lib/rules";

/**
 * Rule 11: `1001-3` → garment, `1001` → order (or paper ticket number), 8+ digits → customer phone.
 * Returns matching orders (without money, so workers can use it too).
 */
export async function GET(req: NextRequest) {
  const user = await requireApi("garment.move");
  if (user instanceof Response) return user;
  const q = parseSearch(req.nextUrl.searchParams.get("q") ?? "");
  const db = tenantDb(user.tenantId);
  const select = {
    id: true,
    orderNumber: true,
    status: true,
    dueAt: true,
    readyAt: true,
    rackSlot: true,
    express: true,
    customer: { select: { name: true } },
    _count: { select: { items: true } },
  } as const;

  if (q.kind === "garment") {
    const item = await db.orderItem.findFirst({ where: { code: q.code }, select: { id: true, orderId: true, code: true } });
    if (!item) return Response.json({ kind: "garment", orders: [] });
    const order = await db.order.findFirst({ where: { id: item.orderId }, select });
    return Response.json({ kind: "garment", code: item.code, itemId: item.id, orders: order ? [order] : [] });
  }
  if (q.kind === "order") {
    const orders = await db.order.findMany({
      where: { OR: [{ orderNumber: q.orderNumber }, { paperTicketNo: q.raw }] },
      select,
      take: 5,
    });
    return Response.json({ kind: "order", orders });
  }
  if (q.kind === "track") {
    const orders = await db.order.findMany({ where: { trackToken: q.token }, select, take: 1 });
    return Response.json({ kind: "order", orders });
  }
  if (q.kind === "phone") {
    const orders = await db.order.findMany({
      where: { customer: { phone: q.phone } },
      select,
      orderBy: { receivedAt: "desc" },
      take: 20,
    });
    return Response.json({ kind: "phone", orders });
  }
  return Response.json({ kind: "none", orders: [] });
}
