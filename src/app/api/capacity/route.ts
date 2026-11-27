import { type NextRequest } from "next/server";
import { tenantDb } from "@/lib/db";
import { requireApi } from "@/lib/session";

/** Garments already promised for one day (shop clock, UTC+1) and the shop's daily limit (0 = none). */
export async function GET(req: NextRequest) {
  const user = await requireApi("order.create");
  if (user instanceof Response) return user;
  const day = req.nextUrl.searchParams.get("date") ?? "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return Response.json({ error: "invalid_input" }, { status: 400 });
  const start = new Date(`${day}T00:00:00+01:00`);
  if (Number.isNaN(start.getTime())) return Response.json({ error: "invalid_input" }, { status: 400 });
  const end = new Date(start.getTime() + 24 * 3600_000);

  const db = tenantDb(user.tenantId);
  const [tenant, count] = await Promise.all([
    db.tenant.findUniqueOrThrow({ where: { id: user.tenantId }, select: { dailyCapacity: true } }),
    db.orderItem.count({ where: { order: { dueAt: { gte: start, lt: end }, collectedAt: null } } }),
  ]);
  return Response.json({ capacity: tenant.dailyCapacity, count });
}
