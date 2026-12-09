import "server-only";
import type { TenantDb } from "@/lib/db";
import { rank, type BonusAction, type BonusRules, type Counts } from "@/lib/bonus";

type Range = { start: Date; end: Date };

/** Everyone in the game: active staff, the owner excluded (the owner gives the prize). */
async function players(db: TenantDb) {
  return db.user.findMany({ where: { active: true, role: { not: "OWNER" } }, select: { id: true, name: true, role: true }, orderBy: { name: "asc" } });
}

/** How many of each kind of work every user did in the range, counted from the records the app already keeps. */
async function counts(db: TenantDb, { start, end }: Range): Promise<Map<string, Counts>> {
  const at = { gte: start, lt: end };
  const [moves, orders, collects, deliveries, payments, messages] = await Promise.all([
    db.stageEvent.groupBy({ by: ["userId"], where: { createdAt: at, undoneAt: null }, _count: true }),
    db.order.groupBy({ by: ["createdById"], where: { receivedAt: at }, _count: true }),
    db.order.groupBy({ by: ["collectedById"], where: { collectedAt: at }, _count: true }),
    db.delivery.groupBy({ by: ["doneById"], where: { doneAt: at, status: "DONE" }, _count: true }),
    db.payment.groupBy({ by: ["userId"], where: { createdAt: at, amount: { gt: 0 } }, _count: true }),
    db.notificationLog.groupBy({ by: ["sentById"], where: { createdAt: at }, _count: true }),
  ]);
  const out = new Map<string, Counts>();
  const add = (action: BonusAction, id: string | null, n: number) => {
    if (!id) return;
    out.set(id, { ...out.get(id), [action]: n });
  };
  moves.forEach((r) => add("move", r.userId, r._count));
  orders.forEach((r) => add("order", r.createdById, r._count));
  collects.forEach((r) => add("collect", r.collectedById, r._count));
  deliveries.forEach((r) => add("delivery", r.doneById, r._count));
  payments.forEach((r) => add("payment", r.userId, r._count));
  messages.forEach((r) => add("message", r.sentById, r._count));
  return out;
}

export async function leaderboard(db: TenantDb, range: Range, rules: BonusRules) {
  const [people, c] = await Promise.all([players(db), counts(db, range)]);
  return rank(
    people.map((p) => ({ ...p, counts: c.get(p.id) ?? {} })),
    rules,
  );
}
export type Leaderboard = Awaited<ReturnType<typeof leaderboard>>;

/** `detail` is a code or number; `kind` is a stage, delivery kind or message template for the page to translate. */
export type FeedItem = { at: Date; userId: string; user: string; action: BonusAction; detail: string; kind?: string; href?: string };

/** The latest work across the shop, newest first (owner's activity feed). */
export async function activityFeed(db: TenantDb, { start, end }: Range, take = 40): Promise<FeedItem[]> {
  const at = { gte: start, lt: end };
  const user = { select: { name: true } };
  const [moves, orders, collects, deliveries, messages] = await Promise.all([
    db.stageEvent.findMany({
      where: { createdAt: at, undoneAt: null },
      orderBy: { createdAt: "desc" },
      take,
      select: { createdAt: true, userId: true, toStage: true, user, orderItem: { select: { code: true, orderId: true } } },
    }),
    db.order.findMany({ where: { receivedAt: at }, orderBy: { receivedAt: "desc" }, take, select: { id: true, receivedAt: true, orderNumber: true, createdById: true, createdBy: user } }),
    db.order.findMany({
      where: { collectedAt: at },
      orderBy: { collectedAt: "desc" },
      take,
      select: { id: true, collectedAt: true, orderNumber: true, collectedById: true, collectedBy: user },
    }),
    db.delivery.findMany({ where: { doneAt: at, status: "DONE" }, orderBy: { doneAt: "desc" }, take, select: { doneAt: true, kind: true, doneById: true, doneBy: user, orderId: true } }),
    db.notificationLog.findMany({
      where: { createdAt: at },
      orderBy: { createdAt: "desc" },
      take,
      select: { createdAt: true, template: true, sentById: true, sentBy: user, order: { select: { id: true, orderNumber: true } } },
    }),
  ]);
  const items: FeedItem[] = [
    ...moves.map((m) => ({ at: m.createdAt, userId: m.userId, user: m.user.name, action: "move" as const, detail: m.orderItem.code, kind: m.toStage, href: `/orders/${m.orderItem.orderId}` })),
    ...orders.map((o) => ({ at: o.receivedAt, userId: o.createdById, user: o.createdBy.name, action: "order" as const, detail: `#${o.orderNumber}`, href: `/orders/${o.id}` })),
    ...collects.map((o) => ({ at: o.collectedAt!, userId: o.collectedById ?? "", user: o.collectedBy?.name ?? "", action: "collect" as const, detail: `#${o.orderNumber}`, href: `/orders/${o.id}` })),
    ...deliveries.map((d) => ({
      at: d.doneAt!,
      userId: d.doneById ?? "",
      user: d.doneBy?.name ?? "",
      action: "delivery" as const,
      detail: "",
      kind: d.kind,
      href: d.orderId ? `/orders/${d.orderId}` : undefined,
    })),
    ...messages.map((n) => ({ at: n.createdAt, userId: n.sentById, user: n.sentBy.name, action: "message" as const, detail: `#${n.order.orderNumber}`, kind: n.template, href: `/orders/${n.order.id}` })),
  ];
  return items.sort((a, b) => b.at.getTime() - a.at.getTime()).slice(0, take);
}
