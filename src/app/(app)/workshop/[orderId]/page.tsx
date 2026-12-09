import { notFound } from "next/navigation";
import { getLocale } from "next-intl/server";
import { requirePage } from "@/lib/session";
import { tenantDb } from "@/lib/db";
import { can } from "@/lib/permissions";
import { loadOrder } from "@/lib/order-view";
import { trackUrl } from "@/lib/public-url";
import { orderWhatsappLink } from "@/lib/whatsapp";
import { firstName } from "@/lib/format";
import { isLate } from "@/lib/rules";
import { Workbench, type WorkbenchOrder } from "./workbench";

export const metadata = { title: "Workshop" };

export default async function WorkshopOrderPage({ params, searchParams }: PageProps<"/workshop/[orderId]">) {
  const user = await requirePage("garment.move");
  const { orderId } = await params;
  const { item } = await searchParams;
  const locale = await getLocale();
  const db = tenantDb(user.tenantId);
  const o = /^[0-9a-f-]{36}$/i.test(orderId) ? await loadOrder(db, orderId, locale) : null;
  if (!o) notFound();

  const history = await db.stageEvent.findMany({
    where: { orderItemId: { in: o.items.map((i) => i.id) } },
    orderBy: { createdAt: "desc" },
    take: 100,
    include: { user: { select: { name: true } }, orderItem: { select: { code: true } } },
  });

  // Deliberately no prices or balances here: workers must not see money (spec §4).
  const order: WorkbenchOrder = {
    id: o.id,
    orderNumber: o.orderNumber,
    customer: firstName(o.customer.name),
    dueAt: o.dueAt.toISOString(),
    express: o.express,
    late: isLate(o, new Date()),
    readyAt: o.readyAt?.toISOString() ?? null,
    collectedAt: o.collectedAt?.toISOString() ?? null,
    rackSlot: o.rackSlot,
    items: o.items.map((i) => ({
      id: i.id,
      code: i.code,
      name: i.name,
      icon: i.icon,
      workshop: i.workshop,
      mine: !user.workshopId || i.workshopId === user.workshopId,
      colour: i.colour,
      serviceName: i.serviceName,
      route: i.route,
      stage: i.stage,
      onHold: i.onHold,
      conditions: i.conditions,
      instructions: i.instructions,
      note: i.note,
      openIssue: i.openIssue ? { ...i.openIssue, at: i.openIssue.at.toISOString() } : null,
    })),
    notes: o.notes.map((n) => ({ ...n, at: n.at.toISOString() })),
    history: history.map((h) => ({
      id: h.id,
      code: h.orderItem.code,
      from: h.fromStage,
      to: h.toStage,
      by: h.user.name,
      at: h.createdAt.toISOString(),
      undone: !!h.undoneAt,
    })),
  };

  return (
    <Workbench
      order={order}
      highlight={typeof item === "string" ? item : null}
      canResolve={can(user.role, "issue.resolve")}
      canRevert={can(user.role, "history.revert")}
      canRefund={can(user.role, "money.view")}
      readyLink={o.readyAt && !o.collectedAt ? orderWhatsappLink("ready", { ...o, itemCount: o.items.length }, o.customer, o.tenant, new Date(), await trackUrl(o.trackToken)) : null}
    />
  );
}
