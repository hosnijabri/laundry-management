"use server";

import { runAction } from "@/lib/session";
import {
  RuleError,
  assertMoveAllowed,
  canMarkReady,
  canUndo,
  firstProcessingStage,
  fromMillimes,
  normalizeRackSlot,
  routeFor,
  toMillimes,
  type Stage,
} from "@/lib/rules";
import { issueSchema, moveSchema, noteSchema, readySchema, resolveSchema, undoSchema } from "@/lib/schemas";
import { audit, openCashSessionId, syncOrderStatus } from "@/lib/domain";
import type { TenantTx } from "@/lib/db";
import type { Stage as DbStage } from "@/generated/prisma/client";

/** Rule 6: one step along the route (or back from QC). Each move writes a StageEvent. */
export async function moveItems(raw: unknown) {
  return runAction(moveSchema, "garment.move", raw, async (input, { user, db }) =>
    db.$transaction(async (tx) => {
      const items = await tx.orderItem.findMany({ where: { id: { in: input.itemIds } }, include: { service: true } });
      if (items.length !== new Set(input.itemIds).size) throw new RuleError("not_found");
      if (user.workshopId && items.some((i) => i.workshopId !== user.workshopId)) throw new RuleError("other_workshop");
      const eventIds: string[] = [];
      const orderIds = new Set<string>();
      for (const it of items) {
        const route = routeFor(it.service.code, it.service.route as Stage[]);
        assertMoveAllowed({ route, currentStage: it.currentStage as Stage, onHold: it.onHold }, input.to);
        // Conditional update: a second device moving the same garment gets "stale" instead of a double move.
        const r = await tx.orderItem.updateMany({
          where: { id: it.id, currentStage: it.currentStage, onHold: false },
          data: { currentStage: input.to as DbStage },
        });
        if (r.count !== 1) throw new RuleError("stale_item");
        const ev = await tx.stageEvent.create({
          data: {
            tenantId: user.tenantId,
            orderItemId: it.id,
            fromStage: it.currentStage,
            toStage: input.to as DbStage,
            userId: user.id,
            device: input.device,
          },
        });
        eventIds.push(ev.id);
        orderIds.add(it.orderId);
      }
      for (const id of orderIds) await syncOrderStatus(tx, id);
      return { eventIds };
    }),
  );
}

async function revertReady(tx: TenantTx, orderId: string, now: Date) {
  const items = await tx.orderItem.findMany({ where: { orderId }, select: { id: true, currentStage: true } });
  if (items.some((i) => i.currentStage === "COLLECTED")) throw new RuleError("item_finished");
  const ids = items.filter((i) => i.currentStage === "READY").map((i) => i.id);
  await tx.orderItem.updateMany({ where: { id: { in: ids } }, data: { currentStage: "QC" } });
  await tx.stageEvent.updateMany({
    where: { orderItemId: { in: ids }, toStage: "READY", undoneAt: null },
    data: { undoneAt: now },
  });
  await tx.order.update({ where: { id: orderId }, data: { readyAt: null, rackSlot: null } });
}

/** Rule 7: same user within 10 s; OWNER can revert any move from history. Reverting READY reverts the whole order. */
export async function undoMoves(raw: unknown) {
  return runAction(undoSchema, "garment.move", raw, async (input, { user, db }) =>
    db.$transaction(async (tx) => {
      const now = new Date();
      const events = await tx.stageEvent.findMany({
        where: { id: { in: input.eventIds } },
        include: { orderItem: { select: { id: true, orderId: true, currentStage: true } } },
        orderBy: { createdAt: "desc" },
      });
      if (events.length !== input.eventIds.length) throw new RuleError("not_found");
      const orderIds = new Set<string>();
      const readyReverted = new Set<string>();
      for (const ev of events) {
        if (!canUndo(ev, user, now)) throw new RuleError(ev.undoneAt ? "already_undone" : "undo_expired");
        orderIds.add(ev.orderItem.orderId);
        if (ev.toStage === "READY") {
          if (!readyReverted.has(ev.orderItem.orderId)) {
            await revertReady(tx, ev.orderItem.orderId, now);
            readyReverted.add(ev.orderItem.orderId);
          }
          continue;
        }
        if (ev.orderItem.currentStage !== ev.toStage) throw new RuleError("undo_conflict");
        const r = await tx.orderItem.updateMany({
          where: { id: ev.orderItemId, currentStage: ev.toStage },
          data: { currentStage: ev.fromStage },
        });
        if (r.count !== 1) throw new RuleError("undo_conflict");
        await tx.stageEvent.update({ where: { id: ev.id }, data: { undoneAt: now } });
        if (user.role === "OWNER" && ev.userId !== user.id)
          await audit(tx, user, "REVERT_MOVE", "StageEvent", ev.id, { stage: ev.toStage }, { stage: ev.fromStage });
      }
      for (const id of orderIds) await syncOrderStatus(tx, id);
      return { undone: events.length };
    }),
  );
}

/** Rule 8: all items at QC, none on hold, rack slot + garment count confirmed. */
export async function markReady(raw: unknown) {
  return runAction(readySchema, "garment.move", raw, async (input, { user, db }) =>
    db.$transaction(async (tx) => {
      const o = await tx.order.findFirst({ where: { id: input.orderId }, include: { items: true } });
      if (!o) throw new RuleError("not_found");
      if (o.readyAt) throw new RuleError("already_ready");
      if (!canMarkReady(o.items.map((i) => ({ currentStage: i.currentStage as Stage, onHold: i.onHold }))))
        throw new RuleError("not_all_at_qc");
      if (input.count !== o.items.length) throw new RuleError("count_mismatch");
      const rackSlot = normalizeRackSlot(input.rackSlot);
      if (!rackSlot) throw new RuleError("invalid_rack");
      const r = await tx.orderItem.updateMany({
        where: { orderId: o.id, currentStage: "QC", onHold: false },
        data: { currentStage: "READY" },
      });
      if (r.count !== o.items.length) throw new RuleError("stale_item");
      const now = new Date();
      const events = await tx.stageEvent.createManyAndReturn({
        data: o.items.map((i) => ({
          tenantId: user.tenantId,
          orderItemId: i.id,
          fromStage: "QC" as DbStage,
          toStage: "READY" as DbStage,
          userId: user.id,
          createdAt: now,
        })),
        select: { id: true },
      });
      await tx.order.update({ where: { id: o.id }, data: { readyAt: now, rackSlot, status: "READY" } });
      return { eventIds: events.map((e) => e.id), rackSlot };
    }),
  );
}

/** Rule 9: reporting an issue puts the garment on hold until an OWNER/MANAGER resolves it. */
export async function reportIssue(raw: unknown) {
  return runAction(issueSchema, "garment.move", raw, async (input, { user, db }) =>
    db.$transaction(async (tx) => {
      const it = await tx.orderItem.findFirst({ where: { id: input.itemId } });
      if (!it) throw new RuleError("not_found");
      if (user.workshopId && it.workshopId !== user.workshopId) throw new RuleError("other_workshop");
      if (it.currentStage === "READY" || it.currentStage === "COLLECTED") throw new RuleError("item_finished");
      if (it.onHold) throw new RuleError("already_on_hold");
      await tx.issue.create({
        data: { tenantId: user.tenantId, orderItemId: it.id, type: input.type, note: input.note, createdById: user.id },
      });
      await tx.orderItem.update({ where: { id: it.id }, data: { onHold: true } });
      await syncOrderStatus(tx, it.orderId);
      return true;
    }),
  );
}

export async function resolveIssue(raw: unknown) {
  return runAction(resolveSchema, "issue.resolve", raw, async (input, { user, db }) =>
    db.$transaction(async (tx) => {
      const issue = await tx.issue.findFirst({
        where: { id: input.issueId, status: "OPEN" },
        include: { orderItem: { include: { service: true, order: true } } },
      });
      if (!issue) throw new RuleError("not_found");
      const it = issue.orderItem;
      const now = new Date();

      if (input.resolution === "RETRY") {
        const to = firstProcessingStage(routeFor(it.service.code, it.service.route as Stage[]));
        await tx.orderItem.update({ where: { id: it.id }, data: { onHold: false, currentStage: to as DbStage } });
        if (to !== it.currentStage)
          await tx.stageEvent.create({
            data: { tenantId: user.tenantId, orderItemId: it.id, fromStage: it.currentStage, toStage: to as DbStage, userId: user.id },
          });
      } else {
        await tx.orderItem.update({ where: { id: it.id }, data: { onHold: false } });
      }

      if (input.resolution === "COMPENSATE" && input.refund && toMillimes(input.refund) > 0) {
        const refund = toMillimes(input.refund);
        if (refund > toMillimes(it.order.paid)) throw new RuleError("refund_exceeds_paid");
        await tx.payment.create({
          data: {
            tenantId: user.tenantId,
            orderId: it.orderId,
            amount: fromMillimes(-refund),
            method: "CASH",
            userId: user.id,
            cashSessionId: await openCashSessionId(tx, it.order.branchId),
          },
        });
        await tx.order.update({
          where: { id: it.orderId },
          data: { paid: fromMillimes(toMillimes(it.order.paid) - refund) },
        });
        await audit(tx, user, "REFUND", "Order", it.orderId, { paid: it.order.paid.toString() }, { refund: fromMillimes(refund), issueId: issue.id });
      }
      if (input.note)
        await tx.note.create({
          data: { tenantId: user.tenantId, orderId: it.orderId, orderItemId: it.id, userId: user.id, body: input.note },
        });

      await tx.issue.update({
        where: { id: issue.id },
        data: { status: "RESOLVED", resolution: input.resolution, resolvedById: user.id, resolvedAt: now },
      });
      await syncOrderStatus(tx, it.orderId);
      return true;
    }),
  );
}

export async function addNote(raw: unknown) {
  return runAction(noteSchema, "garment.move", raw, async (input, { user, db }) => {
    const o = await db.order.findFirst({ where: { id: input.orderId }, select: { id: true } });
    if (!o) throw new RuleError("not_found");
    if (input.orderItemId) {
      const it = await db.orderItem.findFirst({ where: { id: input.orderItemId, orderId: o.id }, select: { id: true } });
      if (!it) throw new RuleError("not_found");
    }
    await db.note.create({
      data: { tenantId: user.tenantId, orderId: o.id, orderItemId: input.orderItemId, userId: user.id, body: input.body },
    });
    return true;
  });
}
