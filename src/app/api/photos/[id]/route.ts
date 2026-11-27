import { type NextRequest } from "next/server";
import { tenantDb } from "@/lib/db";
import { requireApi } from "@/lib/session";

const isId = (id: string) => /^[0-9a-f-]{36}$/i.test(id);

export async function GET(_req: NextRequest, ctx: RouteContext<"/api/photos/[id]">) {
  const user = await requireApi("garment.move");
  if (user instanceof Response) return user;
  const { id } = await ctx.params;
  if (!isId(id)) return new Response(null, { status: 404 });
  const photo = await tenantDb(user.tenantId).garmentPhoto.findFirst({ where: { id }, select: { data: true } });
  if (!photo) return new Response(null, { status: 404 });
  // A photo never changes once saved, so the browser may keep it.
  return new Response(new Uint8Array(photo.data), {
    headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=31536000, immutable" },
  });
}

/** Removes a wrong photo, as long as the order has not been handed over. */
export async function DELETE(_req: NextRequest, ctx: RouteContext<"/api/photos/[id]">) {
  const user = await requireApi("order.create");
  if (user instanceof Response) return user;
  const { id } = await ctx.params;
  if (!isId(id)) return new Response(null, { status: 404 });
  const db = tenantDb(user.tenantId);
  const photo = await db.garmentPhoto.findFirst({ where: { id }, select: { id: true, order: { select: { collectedAt: true } } } });
  if (!photo) return new Response(null, { status: 404 });
  if (photo.order.collectedAt) return Response.json({ error: "order_collected" }, { status: 409 });
  await db.garmentPhoto.deleteMany({ where: { id } });
  return Response.json({ ok: true });
}
