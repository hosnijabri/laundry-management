"use server";

import { runAction } from "@/lib/session";
import { RuleError, fromMillimes, toMillimes } from "@/lib/rules";
import { deliveryDoneSchema, deliveryIdSchema, deliveryRequestSchema } from "@/lib/schemas";
import { audit, collectInTx, shopToday } from "@/lib/domain";

/** Asks the driver to fetch dirty clothes (PICKUP) or bring a finished order back (RETURN). */
export async function requestDelivery(raw: unknown) {
  return runAction(deliveryRequestSchema, "delivery.manage", raw, async (input, { user, db }) =>
    db.$transaction(async (tx) => {
      if (input.date < shopToday()) throw new RuleError("invalid_date");
      const customer = await tx.customer.findFirst({ where: { id: input.customerId } });
      if (!customer) throw new RuleError("customer_not_found");
      const tenant = await tx.tenant.findUniqueOrThrow({ where: { id: user.tenantId } });
      const fee = toMillimes(tenant.deliveryFee);

      if (input.kind === "RETURN") {
        if (!input.orderId) throw new RuleError("not_found");
        const o = await tx.order.findFirst({ where: { id: input.orderId, customerId: customer.id } });
        if (!o) throw new RuleError("not_found");
        if (o.collectedAt) throw new RuleError("order_collected");
        const active = await tx.delivery.count({ where: { orderId: o.id, kind: "RETURN", status: "PENDING" } });
        if (active > 0) throw new RuleError("delivery_exists");
        // The trip is billed on the order itself.
        await tx.order.update({ where: { id: o.id }, data: { total: fromMillimes(toMillimes(o.total) + fee) } });
      }

      const d = await tx.delivery.create({
        data: {
          tenantId: user.tenantId,
          kind: input.kind,
          customerId: customer.id,
          orderId: input.kind === "RETURN" ? input.orderId : null,
          address: input.address,
          scheduledFor: new Date(input.date),
          fee: fromMillimes(fee),
          note: input.note,
          createdById: user.id,
        },
      });
      // Remember the address for next time.
      await tx.customer.updateMany({ where: { id: customer.id, address: "" }, data: { address: input.address } });
      await audit(tx, user, "DELIVERY_REQUEST", "Delivery", d.id, null, { kind: input.kind, date: input.date });
      return { id: d.id };
    }),
  );
}

/** The driver marks the trip done. Returning an order also hands it over and takes the balance. */
export async function completeDelivery(raw: unknown) {
  return runAction(deliveryDoneSchema, "delivery.run", raw, async (input, { user, db }) =>
    db.$transaction(async (tx) => {
      const d = await tx.delivery.findFirst({ where: { id: input.id } });
      if (!d) throw new RuleError("not_found");
      // Conditional update guards against two phones pressing Done.
      const res = await tx.delivery.updateMany({
        where: { id: d.id, status: "PENDING" },
        data: { status: "DONE", doneAt: new Date(), doneById: user.id },
      });
      if (res.count === 0) throw new RuleError("delivery_not_pending");
      if (d.kind === "RETURN" && d.orderId) await collectInTx(tx, user, { orderId: d.orderId, method: input.method, credit: false });
      await audit(tx, user, "DELIVERY_DONE", "Delivery", d.id, { status: "PENDING" }, { status: "DONE" });
      return { id: d.id };
    }),
  );
}

/** Cancels a trip that has not happened yet and takes its fee back off the order. */
export async function cancelDelivery(raw: unknown) {
  return runAction(deliveryIdSchema, "delivery.manage", raw, async (input, { user, db }) =>
    db.$transaction(async (tx) => {
      const d = await tx.delivery.findFirst({ where: { id: input.id } });
      if (!d) throw new RuleError("not_found");
      const res = await tx.delivery.updateMany({ where: { id: d.id, status: "PENDING" }, data: { status: "CANCELLED" } });
      if (res.count === 0) throw new RuleError("delivery_not_pending");
      if (d.orderId) {
        const o = await tx.order.findFirstOrThrow({ where: { id: d.orderId } });
        const total = toMillimes(o.total) - toMillimes(d.fee);
        if (toMillimes(o.paid) > total) throw new RuleError("delivery_fee_paid");
        await tx.order.update({ where: { id: o.id }, data: { total: fromMillimes(total) } });
      }
      await audit(tx, user, "DELIVERY_CANCEL", "Delivery", d.id, { status: "PENDING" }, { status: "CANCELLED" });
      return { id: d.id };
    }),
  );
}
