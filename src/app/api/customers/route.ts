import { type NextRequest } from "next/server";
import { tenantDb } from "@/lib/db";
import { requireApi } from "@/lib/session";
import { PACK_SELECT, openPacksWhere, packActive } from "@/lib/packs";

/** Live customer search for reception: phone digits (prefix/contains) or name. */
export async function GET(req: NextRequest) {
  const user = await requireApi("order.create");
  if (user instanceof Response) return user;
  const q = (req.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 40);
  const digits = q.replace(/\D/g, "").replace(/^(00216|216)(?=\d{8})/, "");
  const byPhone = digits.length >= 3 && digits.length === q.replace(/[\s+]/g, "").length;
  if (!byPhone && q.length < 2) return Response.json({ customers: [] });

  const db = tenantDb(user.tenantId);
  const customers = await db.customer.findMany({
    where: byPhone ? { phone: { contains: digits } } : { name: { contains: q, mode: "insensitive" } },
    take: 6,
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      phone: true,
      address: true,
      isBusiness: true,
      discountPercent: true,
      orders: {
        where: { status: "READY" },
        select: { orderNumber: true, rackSlot: true },
        orderBy: { readyAt: "asc" },
      },
      packs: { where: openPacksWhere(), select: PACK_SELECT, orderBy: { createdAt: "asc" } },
    },
  });
  return Response.json({ customers: customers.map((c) => ({ ...c, packs: c.packs.filter((p) => packActive(p)) })) });
}
