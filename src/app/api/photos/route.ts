import { type NextRequest } from "next/server";
import { tenantDb } from "@/lib/db";
import { requireApi } from "@/lib/session";

const MAX_BYTES = 600_000; // the browser shrinks photos to about 100–200 KB; this only stops abuse
const MAX_PER_ITEM = 4;

/** Intake photo of one garment. multipart: itemId + file (JPEG). */
export async function POST(req: NextRequest) {
  const user = await requireApi("order.create");
  if (user instanceof Response) return user;
  const form = await req.formData().catch(() => null);
  const itemId = form?.get("itemId");
  const file = form?.get("file");
  if (typeof itemId !== "string" || !/^[0-9a-f-]{36}$/i.test(itemId) || !(file instanceof File))
    return Response.json({ error: "invalid_input" }, { status: 400 });
  if (file.size === 0 || file.size > MAX_BYTES) return Response.json({ error: "photo_too_big" }, { status: 400 });
  const bytes = new Uint8Array(await file.arrayBuffer());
  // JPEG magic bytes: the file name and type sent by a browser are not trusted.
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) return Response.json({ error: "photo_invalid" }, { status: 400 });

  const db = tenantDb(user.tenantId);
  const item = await db.orderItem.findFirst({ where: { id: itemId }, select: { id: true, orderId: true, order: { select: { collectedAt: true } } } });
  if (!item) return Response.json({ error: "not_found" }, { status: 404 });
  if (item.order.collectedAt) return Response.json({ error: "order_collected" }, { status: 409 });
  if ((await db.garmentPhoto.count({ where: { orderItemId: item.id } })) >= MAX_PER_ITEM)
    return Response.json({ error: "photo_limit" }, { status: 409 });

  const photo = await db.garmentPhoto.create({
    data: { tenantId: user.tenantId, orderId: item.orderId, orderItemId: item.id, data: bytes, createdById: user.id },
    select: { id: true },
  });
  return Response.json({ id: photo.id });
}
