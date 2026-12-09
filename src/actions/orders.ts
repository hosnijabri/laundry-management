"use server";

import { businessDiscount } from "@/lib/invoice";
import { runAction, type CurrentUser } from "@/lib/session";
import type { TenantTx } from "@/lib/db";
import { orderWhatsappLink } from "@/lib/whatsapp";
import { trackUrl } from "@/lib/public-url";
import { can } from "@/lib/permissions";
import {
  RuleError,
  defaultDueAt,
  fromMillimes,
  garmentCode,
  inspectionOk,
  itemPriceMillimes,
  normalizePhone,
  splitByShares,
  toMillimes,
} from "@/lib/rules";
import { collectSchema, confirmPickupSchema, newOrderSchema, notifySchema, paymentSchema, type NewOrderInput } from "@/lib/schemas";
import { allocateOrderNumber } from "@/lib/order-number";
import { audit, collectInTx, currentPrices, openCashSessionId, shopToday, syncOrderStatus, verifyManagerPin } from "@/lib/domain";
import { assignPacks, coveredPriceMillimes } from "@/lib/packs";
import type { Stage } from "@/generated/prisma/client";

type Piece = { nameAr: string; nameFr: string; nameEn: string; share: number };

export async function createOrder(raw: unknown) {
  return runAction(newOrderSchema, "order.create", raw, async (input, { user, db }) => {
    if (!inspectionOk(input.inspected, input.items)) throw new RuleError("inspection_required");
    return db.$transaction((tx) => orderInTx(tx, user, input));
  });
}

/**
 * The driver counts the clothes with the customer at the door: the trip is done and the ticket is made on the spot,
 * so the customer can follow it at once. Returns the WhatsApp messages that send them the ticket.
 */
export async function confirmPickup(raw: unknown) {
  return runAction(confirmPickupSchema, "delivery.run", raw, async (input, { user, db }) =>
    db.$transaction(async (tx) => {
      const d = await tx.delivery.findFirst({ where: { id: input.id, kind: "PICKUP" } });
      if (!d) throw new RuleError("not_found");
      // Conditional update guards against two phones pressing Done.
      const res = await tx.delivery.updateMany({
        where: { id: d.id, status: "PENDING" },
        data: { status: "DONE", doneAt: new Date(), doneById: user.id },
      });
      if (res.count === 0) throw new RuleError("delivery_not_pending");
      await audit(tx, user, "DELIVERY_DONE", "Delivery", d.id, { status: "PENDING" }, { status: "DONE" });
      const made = await orderInTx(tx, user, {
        customer: { id: d.customerId },
        // Colour and stains are noted at the shop; the door only counts ("" = colour not noted yet).
        items: input.items.flatMap((i) =>
          Array.from({ length: i.qty }, () => ({ garmentTypeId: i.garmentTypeId, serviceId: i.serviceId, colour: "", conditions: [], instructions: [] })),
        ),
        express: false,
        payment: { mode: "later", method: "CASH" },
        inspected: false,
        usePacks: true,
        delivery: { pickupId: d.id },
      });
      const o = await tx.order.findUniqueOrThrow({
        where: { id: made.id },
        select: {
          orderNumber: true,
          dueAt: true,
          total: true,
          paid: true,
          readyAt: true,
          trackToken: true,
          _count: { select: { items: true } },
          customer: { select: { name: true, phone: true, locale: true, familyName: true, familyPhone: true } },
          tenant: { select: { name: true, phone: true, openingHours: true, messages: true } },
        },
      });
      const view = { ...o, itemCount: o._count.items };
      const track = await trackUrl(o.trackToken);
      return {
        id: made.id,
        orderNumber: o.orderNumber,
        wa: orderWhatsappLink("ticket", view, o.customer, o.tenant, new Date(), track),
        family: o.customer.familyPhone
          ? { name: o.customer.familyName, wa: orderWhatsappLink("ticket", view, { ...o.customer, phone: o.customer.familyPhone }, o.tenant, new Date(), track) }
          : null,
      };
    }),
  );
}

/** Prices, packs, number and garments of a new order. Shared by reception and the driver confirming a pickup at the door. */
async function orderInTx(tx: TenantTx, user: CurrentUser, input: NewOrderInput) {
  const discountM = input.discount ? toMillimes(input.discount) : 0;
  const needsApproval = discountM > 0 || input.items.some((i) => i.priceOverride !== undefined);

  let approvedBy: string = user.id;
  if (needsApproval && !can(user.role, "price.override")) {
    if (!input.managerPin) throw new RuleError("manager_pin_required");
    const approver = await verifyManagerPin(tx, input.managerPin);
    if (!approver) throw new RuleError("manager_pin_invalid");
    approvedBy = approver;
  }

  const tenant = await tx.tenant.findUniqueOrThrow({ where: { id: user.tenantId } });
  const branch = await tx.branch.findFirst({ orderBy: { name: "asc" } });
  if (!branch) throw new RuleError("branch_missing");

  // customer
  let customerId: string;
  let businessPercent = 0;
  if ("id" in input.customer) {
    const c = await tx.customer.findFirst({ where: { id: input.customer.id } });
    if (!c) throw new RuleError("customer_not_found");
    customerId = c.id;
    if (c.isBusiness) businessPercent = c.discountPercent;
  } else {
    const phone = normalizePhone(input.customer.phone);
    if (!phone) throw new RuleError("invalid_phone");
    const c = await tx.customer.upsert({
      where: { tenantId_phone: { tenantId: user.tenantId, phone } },
      create: { tenantId: user.tenantId, phone, name: input.customer.name, locale: tenant.defaultLocale },
      update: {},
    });
    customerId = c.id;
  }

  // delivery: a finished pickup this order comes from, and/or a trip back to the customer
  const dl = input.delivery;
  const feeM = toMillimes(tenant.deliveryFee);
  let deliveryM = 0;
  if (dl?.pickupId) {
    const pk = await tx.delivery.findFirst({
      where: { id: dl.pickupId, kind: "PICKUP", status: "DONE", orderId: null, customerId },
    });
    if (!pk) throw new RuleError("pickup_invalid");
    deliveryM += toMillimes(pk.fee);
  }
  if (dl?.returnTo) {
    if (dl.returnTo.date < shopToday()) throw new RuleError("invalid_date");
    deliveryM += feeM;
  }

  // catalogue + prices
  const typeIds = [...new Set(input.items.map((i) => i.garmentTypeId))];
  const serviceIds = [...new Set(input.items.map((i) => i.serviceId))];
  const [types, services, prices] = await Promise.all([
    tx.garmentType.findMany({ where: { id: { in: typeIds }, active: true } }),
    tx.service.findMany({ where: { id: { in: serviceIds }, active: true } }),
    currentPrices(tx, typeIds),
  ]);

  // Prepaid packs pay for the garments they cover. Lock the customer's packs so two orders can't spend the same garment.
  let coveredBy: (string | null)[] = input.items.map(() => null);
  if (input.usePacks) {
    await tx.$queryRaw`SELECT id FROM "CustomerPack" WHERE "customerId" = ${customerId}::uuid AND "tenantId" = ${user.tenantId}::uuid FOR UPDATE`;
    const packs = await tx.customerPack.findMany({ where: { customerId, cancelledAt: null } });
    coveredBy = assignPacks(
      packs,
      input.items.map((l) => ({ garmentTypeId: l.garmentTypeId, serviceId: l.serviceId, priced: l.priceOverride !== undefined })),
    );
  }

  const orderNumber = await allocateOrderNumber(tx, user.tenantId);
  const items: {
    garmentTypeId: string;
    workshopId: string;
    serviceId: string;
    pieceName: string;
    priceSnapshot: number;
    colour: string;
    brand?: string;
    conditions: string[];
    instructions: string[];
    note?: string;
    setGroup: string | null;
    customerPackId: string | null;
  }[] = [];
  const overrides: { line: number; computed: string; override: string }[] = [];

  // Index of each line's first item, so the browser can attach intake photos after saving.
  const lineStart: number[] = [];
  input.items.forEach((line, li) => {
    lineStart.push(items.length);
    const gt = types.find((t) => t.id === line.garmentTypeId);
    const svc = services.find((s) => s.id === line.serviceId);
    if (!gt || !svc) throw new RuleError("catalogue_changed");
    const price = prices.get(`${gt.id}:${svc.id}`);
    if (!price) throw new RuleError("price_missing");
    const packId = coveredBy[li];
    const computed = packId
      ? coveredPriceMillimes(toMillimes(price.amount), Number(svc.priceMultiplier), input.express)
      : itemPriceMillimes(toMillimes(price.amount), Number(svc.priceMultiplier), input.express);
    const lineTotal = line.priceOverride !== undefined ? toMillimes(line.priceOverride) : computed;
    if (line.priceOverride !== undefined && lineTotal !== computed)
      overrides.push({ line: li + 1, computed: fromMillimes(computed), override: fromMillimes(lineTotal) });
    const base = {
      garmentTypeId: gt.id,
      workshopId: gt.workshopId,
      serviceId: svc.id,
      colour: line.colour,
      brand: line.brand || undefined,
      conditions: line.conditions,
      instructions: line.instructions,
      note: line.note || undefined,
      customerPackId: packId,
    };
    const pieces = (Array.isArray(gt.pieces) ? gt.pieces : []) as Piece[];
    if (pieces.length) {
      const parts = splitByShares(lineTotal, pieces.map((p) => p.share));
      const group = `${orderNumber}-${li + 1}`;
      pieces.forEach((p, pi) => items.push({ ...base, pieceName: p.nameAr || gt.nameAr, priceSnapshot: parts[pi], setGroup: group }));
    } else items.push({ ...base, pieceName: gt.nameAr, priceSnapshot: lineTotal, setGroup: null });
  });

  const subtotal = items.reduce((a, i) => a + i.priceSnapshot, 0);
  // Business clients' agreed % is applied on top of any approved manual discount.
  const totalDiscountM = discountM + businessDiscount(subtotal, businessPercent);
  if (totalDiscountM > subtotal) throw new RuleError("discount_too_large");
  const total = subtotal - totalDiscountM + deliveryM;
  const upfront =
    input.payment.mode === "now" ? total : input.payment.mode === "deposit" ? toMillimes(input.payment.amount ?? "0") : 0;
  if (input.payment.mode === "deposit" && upfront <= 0) throw new RuleError("invalid_deposit");
  if (upfront > total) throw new RuleError("payment_exceeds_total");

  const receivedAt = new Date();
  const dueAt = input.dueAt ? new Date(input.dueAt) : defaultDueAt(receivedAt, input.express);
  if (dueAt.getTime() < receivedAt.getTime() - 60_000) throw new RuleError("invalid_due");

  const order = await tx.order.create({
    data: {
      tenantId: user.tenantId,
      branchId: branch.id,
      orderNumber,
      paperTicketNo: input.paperTicketNo || null,
      customerId,
      receivedAt,
      dueAt,
      express: input.express,
      inspected: input.inspected,
      total: fromMillimes(total),
      discount: fromMillimes(totalDiscountM),
      paid: fromMillimes(upfront),
      createdById: user.id,
      items: {
        create: items.map((it, i) => ({
          ...it,
          tenantId: user.tenantId,
          itemSeq: i + 1,
          code: garmentCode(orderNumber, i + 1),
          priceSnapshot: fromMillimes(it.priceSnapshot),
          currentStage: "WAITING" as Stage,
        })),
      },
    },
  });

  // One garment off each pack per covered line (a suit's pieces count once). The DB refuses to go past the quota.
  const perPack = new Map<string, number>();
  for (const id of coveredBy) if (id) perPack.set(id, (perPack.get(id) ?? 0) + 1);
  for (const [id, n] of perPack) {
    const p = await tx.customerPack.update({ where: { id }, data: { used: { increment: n } } });
    await audit(tx, user, "PACK_USED", "CustomerPack", id, { used: p.used - n }, { used: p.used, orderId: order.id });
  }

  if (dl?.pickupId) await tx.delivery.update({ where: { id: dl.pickupId }, data: { orderId: order.id } });
  if (dl?.returnTo) {
    await tx.delivery.create({
      data: {
        tenantId: user.tenantId,
        kind: "RETURN",
        customerId,
        orderId: order.id,
        address: dl.returnTo.address,
        scheduledFor: new Date(dl.returnTo.date),
        fee: fromMillimes(feeM),
        createdById: user.id,
      },
    });
    await tx.customer.updateMany({ where: { id: customerId, address: "" }, data: { address: dl.returnTo.address } });
  }

  if (upfront > 0)
    await tx.payment.create({
      data: {
        tenantId: user.tenantId,
        orderId: order.id,
        amount: fromMillimes(upfront),
        method: input.payment.method,
        userId: user.id,
        cashSessionId: input.payment.method === "CASH" ? await openCashSessionId(tx, branch.id) : null,
      },
    });

  for (const o of overrides) await audit(tx, user, "PRICE_CHANGE", "Order", order.id, { line: o.line, amount: o.computed }, { amount: o.override, approvedBy });
  if (discountM > 0) await audit(tx, user, "DISCOUNT", "Order", order.id, { subtotal: fromMillimes(subtotal) }, { discount: fromMillimes(discountM), approvedBy });

  const made = await tx.orderItem.findMany({ where: { orderId: order.id }, orderBy: { itemSeq: "asc" }, select: { id: true } });
  return { id: order.id, orderNumber, lineItemIds: lineStart.map((i) => made[i].id) };
}

export async function collectOrder(raw: unknown) {
  return runAction(collectSchema, "order.create", raw, async (input, { user, db }) =>
    db.$transaction(async (tx) => ({ id: await collectInTx(tx, user, input) })),
  );
}

export async function addPayment(raw: unknown) {
  return runAction(paymentSchema, "payment.take", raw, async (input, { user, db }) =>
    db.$transaction(async (tx) => {
      const o = await tx.order.findFirst({ where: { id: input.orderId } });
      if (!o) throw new RuleError("not_found");
      const amount = toMillimes(input.amount);
      const balance = toMillimes(o.total) - toMillimes(o.paid);
      if (amount <= 0 || amount > balance) throw new RuleError("payment_exceeds_balance");
      await tx.payment.create({
        data: {
          tenantId: user.tenantId,
          orderId: o.id,
          amount: fromMillimes(amount),
          method: input.method,
          userId: user.id,
          cashSessionId: input.method === "CASH" ? await openCashSessionId(tx, o.branchId) : null,
        },
      });
      await tx.order.update({ where: { id: o.id }, data: { paid: fromMillimes(toMillimes(o.paid) + amount) } });
      await syncOrderStatus(tx, o.id);
      return { id: o.id };
    }),
  );
}

/** Records that a WhatsApp click-to-chat link was opened (the link itself is built server-side). */
export async function logNotification(raw: unknown) {
  return runAction(notifySchema, "garment.move", raw, async (input, { user, db }) => {
    if (input.template !== "ready" && !can(user.role, "order.create")) throw new RuleError("forbidden");
    const o = await db.order.findFirst({ where: { id: input.orderId }, select: { id: true } });
    if (!o) throw new RuleError("not_found");
    await db.notificationLog.create({
      data: { tenantId: user.tenantId, orderId: o.id, template: input.template, sentById: user.id },
    });
    return true;
  });
}
