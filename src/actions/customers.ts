"use server";

import { runAction } from "@/lib/session";
import { RuleError, normalizePhone } from "@/lib/rules";
import { customerSchema } from "@/lib/schemas";
import { can } from "@/lib/permissions";
import { audit } from "@/lib/domain";

/** Reception may edit name/phone/language; business terms (discount, tax id) need price.override. */
export async function saveCustomer(raw: unknown) {
  return runAction(customerSchema, "order.create", raw, async (input, { user, db }) =>
    db.$transaction(async (tx) => {
      const phone = normalizePhone(input.phone);
      if (!phone) throw new RuleError("invalid_phone");
      const clash = await tx.customer.findFirst({ where: { phone, NOT: input.id ? { id: input.id } : undefined } });
      if (clash) throw new RuleError("phone_taken");

      const terms = can(user.role, "price.override")
        ? { isBusiness: input.isBusiness, taxId: input.taxId, address: input.address, discountPercent: input.isBusiness ? input.discountPercent : 0 }
        : {};
      // Older callers don't send the family fields: leave them as they are.
      let family = {};
      if (input.familyPhone !== undefined) {
        const familyPhone = input.familyPhone ? normalizePhone(input.familyPhone) : "";
        if (familyPhone === null) throw new RuleError("invalid_phone");
        family = { familyName: familyPhone ? (input.familyName ?? "") : "", familyPhone };
      }
      const data = { name: input.name, phone, locale: input.locale, ...terms, ...family };

      if (input.id) {
        const before = await tx.customer.findFirst({ where: { id: input.id } });
        if (!before) throw new RuleError("not_found");
        await tx.customer.update({ where: { id: input.id }, data });
        if ("discountPercent" in terms && (before.discountPercent !== terms.discountPercent || before.isBusiness !== terms.isBusiness))
          await audit(tx, user, "CUSTOMER_TERMS", "Customer", input.id, { isBusiness: before.isBusiness, discountPercent: before.discountPercent }, terms);
        return { id: input.id };
      }
      const c = await tx.customer.create({ data: { ...data, tenantId: user.tenantId } });
      return { id: c.id };
    }),
  );
}
