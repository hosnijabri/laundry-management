import { type NextRequest } from "next/server";
import { getLocale } from "next-intl/server";
import { tenantDb } from "@/lib/db";
import { requireApi } from "@/lib/session";
import { nameOf } from "@/i18n/config";
import { orderWhatsappLink } from "@/lib/whatsapp";
import { fromMillimes, isLate, localDateKey, startOfLocalDay, toMillimes } from "@/lib/rules";
import { DAY, periodRange } from "@/lib/period";
import { loadStock } from "@/lib/stock";
import { periodRange as gamePeriod } from "@/lib/bonus";
import { heatGrid } from "@/lib/heat";
import { publicBase } from "@/lib/public-url";


export async function GET(req: NextRequest) {
  const user = await requireApi("dashboard.view");
  if (user instanceof Response) return user;
  const locale = await getLocale();
  const db = tenantDb(user.tenantId);
  const now = new Date();
  const { start, end } = periodRange(req.nextUrl.searchParams, now);
  const today = startOfLocalDay(now);
  const inRange = { gte: start, lt: end };

  const [tenant, active, payments, todayPayments, expenses, users, events, issuesInRange, openIssues, audits, created, collected, readyInRange] =
    await Promise.all([
      db.tenant.findUniqueOrThrow({ where: { id: user.tenantId } }),
      db.order.findMany({
        where: { collectedAt: null },
        select: {
          id: true,
          orderNumber: true,
          status: true,
          dueAt: true,
          readyAt: true,
          collectedAt: true,
          rackSlot: true,
          trackToken: true,
          total: true,
          paid: true,
          customer: { select: { name: true, phone: true, locale: true } },
          items: { select: { currentStage: true, onHold: true } },
        },
      }),
      db.payment.findMany({ where: { createdAt: inRange }, select: { amount: true, method: true, createdAt: true } }),
      db.payment.findMany({ where: { createdAt: { gte: today } }, select: { amount: true, method: true } }),
      db.expense.findMany({ where: { date: inRange }, include: { category: true } }),
      db.user.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, role: true, active: true } }),
      db.stageEvent.groupBy({ by: ["userId"], where: { createdAt: inRange, undoneAt: null }, _count: { _all: true } }),
      db.issue.groupBy({ by: ["createdById"], where: { createdAt: inRange }, _count: { _all: true } }),
      db.issue.findMany({
        where: { status: "OPEN" },
        orderBy: { createdAt: "asc" },
        include: {
          createdBy: { select: { name: true } },
          orderItem: { select: { code: true, orderId: true } },
        },
      }),
      db.auditLog.groupBy({
        by: ["userId"],
        where: { createdAt: inRange, action: { in: ["DISCOUNT", "PRICE_CHANGE"] } },
        _count: { _all: true },
      }),
      db.order.groupBy({ by: ["createdById"], where: { receivedAt: inRange }, _count: { _all: true } }),
      db.order.groupBy({ by: ["collectedById"], where: { collectedAt: inRange }, _count: { _all: true } }),
      db.order.findMany({
        where: { readyAt: inRange },
        select: { receivedAt: true, readyAt: true, items: { select: { service: true } } },
      }),
    ]);
  // Overview cards and charts
  // Same-length window just before the selected period, for the "vs previous" deltas.
  const prevRange = { gte: new Date(start.getTime() - (end.getTime() - start.getTime())), lt: start };
  const [prevReceived, prevHanded, prevPaid] = await Promise.all([
    db.order.findMany({ where: { receivedAt: prevRange }, select: { total: true, _count: { select: { items: true } } } }),
    db.order.findMany({ where: { collectedAt: prevRange }, select: { _count: { select: { items: true } } } }),
    db.payment.aggregate({ where: { createdAt: prevRange }, _sum: { amount: true } }),
  ]);
  const [received, handed, ordersToday, customerCount, typeCount, topTypes, topCustomers, recent] = await Promise.all([
    db.order.findMany({ where: { receivedAt: inRange }, select: { receivedAt: true, total: true, _count: { select: { items: true } } } }),
    db.order.findMany({ where: { collectedAt: inRange }, select: { collectedAt: true, _count: { select: { items: true } } } }),
    db.order.count({ where: { receivedAt: { gte: today } } }),
    db.customer.count(),
    db.garmentType.count({ where: { active: true } }),
    db.orderItem.groupBy({
      by: ["garmentTypeId"],
      where: { order: { receivedAt: inRange } },
      _count: { _all: true },
      orderBy: { _count: { garmentTypeId: "desc" } },
      take: 5,
    }),
    db.order.groupBy({
      by: ["customerId"],
      where: { receivedAt: inRange },
      _sum: { total: true },
      orderBy: { _sum: { total: "desc" } },
      take: 5,
    }),
    db.order.findMany({
      orderBy: { receivedAt: "desc" },
      take: 8,
      select: {
        id: true,
        orderNumber: true,
        status: true,
        receivedAt: true,
        total: true,
        paid: true,
        customer: { select: { name: true } },
        _count: { select: { items: true } },
      },
    }),
  ]);
  const [typeRows, customerRows] = await Promise.all([
    db.garmentType.findMany({ where: { id: { in: topTypes.map((r) => r.garmentTypeId) } } }),
    db.customer.findMany({ where: { id: { in: topCustomers.map((r) => r.customerId) } }, select: { id: true, name: true } }),
  ]);

  const stock = await loadStock(db, { start, end }, locale);
  const supplies = await db.supplyItem.findMany({ where: { active: true }, select: { name: true, unit: true, quantity: true, minQuantity: true } });
  const [serviceUse, workshopLoad] = await Promise.all([
    db.orderItem.groupBy({ by: ["serviceId"], where: { order: { receivedAt: inRange } }, _count: { _all: true } }),
    db.orderItem.groupBy({ by: ["workshopId"], where: { order: { collectedAt: null } }, _count: { _all: true } }),
  ]);
  const [serviceRows, workshopRows] = await Promise.all([
    db.service.findMany({ where: { id: { in: serviceUse.map((r) => r.serviceId) } } }),
    db.workshop.findMany({ where: { id: { in: workshopLoad.map((r) => r.workshopId) } }, orderBy: { sortOrder: "asc" } }),
  ]);
  // Busiest hours: always the last 8 weeks, whatever period is picked (one day is too thin for a pattern).
  const month = gamePeriod("month", now);
  const [heatOrders, monthPaid, base] = await Promise.all([
    db.order.findMany({ where: { receivedAt: { gte: new Date(now.getTime() - 56 * DAY) } }, select: { receivedAt: true } }),
    db.payment.aggregate({ where: { createdAt: { gte: month.start, lt: month.end } }, _sum: { amount: true } }),
    publicBase(),
  ]);
  const undos = await db.stageEvent.groupBy({
    by: ["userId"],
    where: { createdAt: inRange, undoneAt: { not: null } },
    _count: { _all: true },
  });

  // KPIs
  const working = active.filter((o) => o.status === "IN_PROGRESS" || o.status === "ON_HOLD");
  const late = active.filter((o) => isLate(o, now));
  const ready = active.filter((o) => o.status === "READY");
  const balanceOf = (o: { total: unknown; paid: unknown }) =>
    Math.max(0, toMillimes(o.total as string) - toMillimes(o.paid as string));
  const ready7 = ready.filter((o) => now.getTime() - o.readyAt!.getTime() >= 7 * DAY);
  const sum = (rows: { amount: unknown }[]) => rows.reduce((a, r) => a + toMillimes(r.amount as string), 0);
  const todayCash = sum(todayPayments.filter((p) => p.method === "CASH"));
  const todayCard = sum(todayPayments.filter((p) => p.method === "CARD"));

  // Garments by stage (active orders)
  const dueToday = active
    .filter((o) => o.dueAt >= today && o.dueAt.getTime() < today.getTime() + DAY)
    .reduce((a, o) => a + o.items.length, 0);

  const stageKeys = ["WAITING", "WASHING", "DRY_CLEANING", "DRYING", "IRONING", "QC", "ON_HOLD", "READY"] as const;
  const stageCounts = Object.fromEntries(stageKeys.map((k) => [k, 0])) as Record<(typeof stageKeys)[number], number>;
  for (const o of active)
    for (const i of o.items) {
      if (i.onHold) stageCounts.ON_HOLD++;
      else if (i.currentStage in stageCounts) stageCounts[i.currentStage as keyof typeof stageCounts]++;
    }

  // Revenue and garments in/out per day
  const days = [] as { date: string; cash: number; card: number; received: number; handed: number; orders: number; ordersOut: number; billed: number }[];
  for (let t = start.getTime(); t < end.getTime(); t += DAY)
    days.push({ date: localDateKey(new Date(t)), cash: 0, card: 0, received: 0, handed: 0, orders: 0, ordersOut: 0, billed: 0 });
  for (const o of received) {
    const d = days.find((x) => x.date === localDateKey(o.receivedAt));
    if (d) {
      d.received += o._count.items;
      d.orders++;
      d.billed += toMillimes(o.total);
    }
  }
  for (const o of handed) {
    const d = days.find((x) => x.date === localDateKey(o.collectedAt!));
    if (d) {
      d.handed += o._count.items;
      d.ordersOut++;
    }
  }
  for (const p of payments) {
    const d = days.find((x) => x.date === localDateKey(p.createdAt));
    if (d) d[p.method === "CASH" ? "cash" : "card"] += toMillimes(p.amount);
  }
  const revenue = sum(payments);
  const expenseTotal = sum(expenses);
  const byCategory = new Map<string, number>();
  for (const e of expenses) {
    const k = nameOf(e.category, locale);
    byCategory.set(k, (byCategory.get(k) ?? 0) + toMillimes(e.amount));
  }

  // Turnaround per service (hours from received to ready)
  const turn = new Map<string, { name: string; n: number; hours: number }>();
  for (const o of readyInRange) {
    const h = (o.readyAt!.getTime() - o.receivedAt.getTime()) / 3600_000;
    for (const s of new Map(o.items.map((i) => [i.service.id, i.service])).values()) {
      const r = turn.get(s.id) ?? { name: nameOf(s, locale), n: 0, hours: 0 };
      r.n++;
      r.hours += h;
      turn.set(s.id, r);
    }
  }

  function tally<T extends { _count: { _all: number } }>(rows: T[], key: (r: T) => string | null) {
    const m = new Map<string, number>();
    for (const r of rows) {
      const k = key(r);
      if (k) m.set(k, r._count._all);
    }
    return m;
  }
  const registered = tally(created, (r) => r.createdById);
  const collections = tally(collected, (r) => r.collectedById);
  const moves = tally(events, (r) => r.userId);
  const reported = tally(issuesInRange, (r) => r.createdById);
  const undone = tally(undos, (r) => r.userId);
  const discounts = tally(audits, (r) => r.userId);

  return Response.json({
    range: { start: localDateKey(start), end: localDateKey(new Date(end.getTime() - 1)) },
    kpis: {
      activeOrders: working.length,
      activeGarments: working.reduce((a, o) => a + o.items.length, 0),
      lateOrders: late.length,
      lateNumbers: late.slice(0, 6).map((o) => o.orderNumber),
      readyOrders: ready.length,
      readyGarments: ready.reduce((a, o) => a + o.items.length, 0),
      uncollected7: ready7.length,
      uncollected7Unpaid: fromMillimes(ready7.reduce((a, o) => a + balanceOf(o), 0)),
      todayRevenue: fromMillimes(todayCash + todayCard),
      todayCash: fromMillimes(todayCash),
      todayCard: fromMillimes(todayCard),
    },
    overview: {
      ordersReceived: received.length,
      ordersToday,
      ordersCollected: handed.length,
      billed: fromMillimes(received.reduce((a, o) => a + toMillimes(o.total), 0)),
      unpaid: fromMillimes(active.reduce((a, o) => a + balanceOf(o), 0)),
      garmentsReceived: received.reduce((a, o) => a + o._count.items, 0),
      garmentsHanded: handed.reduce((a, o) => a + o._count.items, 0),
      garmentsInShop: active.reduce((a, o) => a + o.items.length, 0),
      customers: customerCount,
      garmentTypes: typeCount,
    },
    previous: {
      ordersReceived: prevReceived.length,
      ordersCollected: prevHanded.length,
      billed: fromMillimes(prevReceived.reduce((a, o) => a + toMillimes(o.total), 0)),
      collected: fromMillimes(toMillimes(prevPaid._sum.amount ?? 0)),
      garmentsReceived: prevReceived.reduce((a, o) => a + o._count.items, 0),
      garmentsHanded: prevHanded.reduce((a, o) => a + o._count.items, 0),
    },
    daily: days.map((d) => ({
      orders: d.orders,
      ordersOut: d.ordersOut,
      billed: d.billed / 1000,
      collected: (d.cash + d.card) / 1000,
      received: d.received,
      handed: d.handed,
    })),
    stock: { rows: stock.rows.filter((r) => r.received || r.handed || r.inShop).slice(0, 6), totals: stock.totals },
    services: serviceUse
      .map((r) => ({ code: serviceRows.find((x) => x.id === r.serviceId)?.code ?? "", name: nameOf(serviceRows.find((x) => x.id === r.serviceId) ?? { nameAr: "—", nameFr: "—", nameEn: "—" }, locale), count: r._count._all }))
      .sort((a, b) => b.count - a.count),
    workshops: workshopRows.map((w) => ({ name: nameOf(w, locale), count: workshopLoad.find((r) => r.workshopId === w.id)?._count._all ?? 0 })),
    paymentsByMethod: Object.fromEntries(
      (["CASH", "CARD", "TRANSFER", "CHEQUE"] as const).map((m) => [m, fromMillimes(sum(payments.filter((p) => p.method === m)))]),
    ),
    lowSupplies: supplies
      .filter((s) => Number(s.quantity) <= Number(s.minQuantity))
      .map((s) => ({ name: s.name, quantity: String(Number(s.quantity)), unit: s.unit })),
    stages: stageKeys.map((k) => ({ stage: k, count: stageCounts[k] })),
    revenueByDay: days.map((d) => ({ date: d.date, cash: d.cash / 1000, card: d.card / 1000 })),
    garmentsByDay: days.map((d) => ({ date: d.date, received: d.received, handed: d.handed })),
    topGarments: topTypes.map((r) => {
      const g = typeRows.find((x) => x.id === r.garmentTypeId);
      return { name: g ? nameOf(g, locale) : "—", count: r._count._all };
    }),
    topCustomers: topCustomers.map((r) => ({
      name: customerRows.find((c) => c.id === r.customerId)?.name ?? "—",
      amount: Number(r._sum.total ?? 0),
    })),
    recentOrders: recent.map((o) => ({
      id: o.id,
      orderNumber: o.orderNumber,
      customer: o.customer.name,
      status: o.status,
      at: o.receivedAt,
      garments: o._count.items,
      total: fromMillimes(toMillimes(o.total)),
      balance: fromMillimes(balanceOf(o)),
    })),
    period: {
      revenue: fromMillimes(revenue),
      expenses: fromMillimes(expenseTotal),
      profit: fromMillimes(revenue - expenseTotal),
      byCategory: [...byCategory.entries()].map(([name, m]) => ({ name, amount: fromMillimes(m) })),
    },
    uncollected: ready
      .sort((a, b) => a.readyAt!.getTime() - b.readyAt!.getTime())
      .map((o) => {
        const daysWaiting = Math.floor((now.getTime() - o.readyAt!.getTime()) / DAY);
        return {
          id: o.id,
          orderNumber: o.orderNumber,
          customer: o.customer.name,
          rackSlot: o.rackSlot,
          days: daysWaiting,
          balance: fromMillimes(balanceOf(o)),
          whatsapp: orderWhatsappLink(
            daysWaiting >= 3 ? "reminder" : "ready",
            { ...o, itemCount: o.items.length },
            o.customer,
            tenant,
            now,
            `${base}/t/${o.trackToken}`,
          ),
          template: daysWaiting >= 3 ? "reminder" : "ready",
        };
      }),
    employees: users.map((u) => ({
      id: u.id,
      name: u.name,
      role: u.role,
      active: u.active,
      registered: registered.get(u.id) ?? 0,
      collections: collections.get(u.id) ?? 0,
      moves: moves.get(u.id) ?? 0,
      issues: reported.get(u.id) ?? 0,
      undos: undone.get(u.id) ?? 0,
      discounts: discounts.get(u.id) ?? 0,
    })),
    openIssues: openIssues.map((i) => ({
      id: i.id,
      type: i.type,
      note: i.note,
      code: i.orderItem.code,
      orderId: i.orderItem.orderId,
      by: i.createdBy.name,
      at: i.createdAt,
    })),
    heatmap: heatGrid(heatOrders.map((o) => o.receivedAt)),
    goal: Number(tenant.monthlyGoal) > 0 ? { target: fromMillimes(toMillimes(tenant.monthlyGoal)), done: fromMillimes(toMillimes(monthPaid._sum.amount ?? 0)) } : null,
    drum: { dueToday, capacity: tenant.dailyCapacity, processing: stock.totals.processing },
    turnaround: [...turn.values()].map((r) => ({ service: r.name, orders: r.n, avgHours: Math.round((r.hours / r.n) * 10) / 10 })),
  });
}
