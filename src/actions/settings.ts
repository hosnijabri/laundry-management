"use server";

import bcrypt from "bcryptjs";
import { runAction } from "@/lib/session";
import { RuleError, fromMillimes, toMillimes } from "@/lib/rules";
import { categorySchema, garmentTypeSchema, serviceSchema, shopSchema, staffSchema, textsSchema, workshopSchema } from "@/lib/schemas";
import { audit } from "@/lib/domain";
import { GARMENT_ICONS } from "@/components/garment-icon";

export async function updateShop(raw: unknown) {
  return runAction(shopSchema, "settings.manage", raw, async (input, { user, db }) =>
    db.$transaction(async (tx) => {
      const tenant = await tx.tenant.findUniqueOrThrow({ where: { id: user.tenantId } });
      if (input.firstOrderNumber !== tenant.firstOrderNumber) {
        // Only move numbering forward past every existing order, so numbers stay unique.
        const max = await tx.order.aggregate({ _max: { orderNumber: true } });
        if (max._max.orderNumber !== null && input.firstOrderNumber <= max._max.orderNumber)
          throw new RuleError("first_number_too_low");
        await tx.orderCounter.upsert({
          where: { tenantId: user.tenantId },
          create: { tenantId: user.tenantId, nextNumber: input.firstOrderNumber },
          update: { nextNumber: input.firstOrderNumber },
        });
      }
      await tx.tenant.update({ where: { id: user.tenantId }, data: input });
      await audit(tx, user, "SHOP_UPDATE", "Tenant", user.tenantId, { firstOrderNumber: tenant.firstOrderNumber }, input);
      return true;
    }),
  );
}

export async function saveTexts(raw: unknown) {
  return runAction(textsSchema, "settings.manage", raw, async (input, { user, db }) => {
    await db.tenant.update({ where: { id: user.tenantId }, data: { messages: input } });
    return true;
  });
}

export async function saveStaff(raw: unknown) {
  return runAction(staffSchema, "settings.manage", raw, async (input, { user, db }) =>
    db.$transaction(async (tx) => {
      const email = input.email ? input.email.toLowerCase() : null;
      const canPassword = input.role === "OWNER" || input.role === "MANAGER";
      if (input.id === user.id && (!input.active || input.role !== "OWNER")) throw new RuleError("cannot_demote_self");
      if (email) {
        const clash = await tx.user.findFirst({ where: { email, NOT: input.id ? { id: input.id } : undefined } });
        if (clash) throw new RuleError("email_taken");
      }
      const workshopId = input.role === "WORKER" && input.workshopId ? input.workshopId : null;
      if (workshopId && !(await tx.workshop.findFirst({ where: { id: workshopId } }))) throw new RuleError("not_found");
      const data = {
        name: input.name,
        role: input.role,
        workshopId,
        active: input.active,
        email: canPassword ? email : null,
        ...(input.pin ? { pinHash: await bcrypt.hash(input.pin, 10) } : {}),
        ...(canPassword && input.password ? { passwordHash: await bcrypt.hash(input.password, 10) } : {}),
        ...(!canPassword ? { passwordHash: null } : {}),
      };
      if (input.id) {
        const before = await tx.user.findFirst({ where: { id: input.id } });
        if (!before) throw new RuleError("not_found");
        await tx.user.update({ where: { id: input.id }, data });
        await audit(tx, user, "STAFF_UPDATE", "User", input.id, { role: before.role, active: before.active }, {
          role: input.role,
          active: input.active,
          pinReset: !!input.pin,
          passwordReset: !!input.password,
        });
        return { id: input.id };
      }
      if (!input.pin) throw new RuleError("pin_required");
      const created = await tx.user.create({ data: { ...data, tenantId: user.tenantId } });
      await audit(tx, user, "STAFF_CREATE", "User", created.id, null, { role: input.role });
      return { id: created.id };
    }),
  );
}

export async function saveGarmentType(raw: unknown) {
  return runAction(garmentTypeSchema, "settings.manage", raw, async (input, { user, db }) =>
    db.$transaction(async (tx) => {
      if (!GARMENT_ICONS.includes(input.icon)) throw new RuleError("invalid_input");
      if (!(await tx.workshop.findFirst({ where: { id: input.workshopId } }))) throw new RuleError("not_found");
      const data = {
        nameAr: input.nameAr,
        nameFr: input.nameFr,
        nameEn: input.nameEn,
        icon: input.icon,
        workshopId: input.workshopId,
        sortOrder: input.sortOrder,
        active: input.active,
        pieces: input.pieces,
      };
      const gt = input.id
        ? await tx.garmentType.update({ where: { id: input.id }, data })
        : await tx.garmentType.create({ data: { ...data, tenantId: user.tenantId } });

      // Prices are versioned: a change closes the current row and opens a new one. Old orders keep their snapshot.
      const now = new Date();
      for (const p of input.prices) {
        const svc = await tx.service.findFirst({ where: { id: p.serviceId } });
        if (!svc) throw new RuleError("not_found");
        const current = await tx.price.findFirst({
          where: { garmentTypeId: gt.id, serviceId: p.serviceId, validTo: null },
          orderBy: { validFrom: "desc" },
        });
        const next = p.amount === "" ? null : toMillimes(p.amount);
        const cur = current ? toMillimes(current.amount) : null;
        if (next === cur) continue;
        if (current) await tx.price.update({ where: { id: current.id }, data: { validTo: now } });
        if (next !== null)
          await tx.price.create({
            data: { tenantId: user.tenantId, garmentTypeId: gt.id, serviceId: p.serviceId, amount: fromMillimes(next), validFrom: now },
          });
        await audit(tx, user, "PRICE_LIST", "Price", `${gt.id}:${p.serviceId}`, { amount: cur === null ? null : fromMillimes(cur) }, {
          amount: next === null ? null : fromMillimes(next),
        });
      }
      return { id: gt.id };
    }),
  );
}

export async function saveService(raw: unknown) {
  return runAction(serviceSchema, "settings.manage", raw, async (input, { db }) => {
    const { id, ...data } = input;
    const r = await db.service.updateMany({ where: { id }, data: { ...data, priceMultiplier: data.priceMultiplier.toFixed(3) } });
    if (r.count !== 1) throw new RuleError("not_found");
    return true;
  });
}

export async function saveCategory(raw: unknown) {
  return runAction(categorySchema, "settings.manage", raw, async (input, { user, db }) => {
    const { id, ...data } = input;
    if (id) {
      const r = await db.expenseCategory.updateMany({ where: { id }, data });
      if (r.count !== 1) throw new RuleError("not_found");
      return { id };
    }
    const c = await db.expenseCategory.create({ data: { ...data, tenantId: user.tenantId } });
    return { id: c.id };
  });
}

export async function saveWorkshop(raw: unknown) {
  return runAction(workshopSchema, "settings.manage", raw, async (input, { user, db }) => {
    const { id, ...data } = input;
    if (id) {
      const r = await db.workshop.updateMany({ where: { id }, data });
      if (r.count !== 1) throw new RuleError("not_found");
      return { id };
    }
    const max = await db.workshop.aggregate({ _max: { sortOrder: true } });
    const w = await db.workshop.create({ data: { ...data, sortOrder: (max._max.sortOrder ?? 0) + 1, tenantId: user.tenantId } });
    return { id: w.id };
  });
}
