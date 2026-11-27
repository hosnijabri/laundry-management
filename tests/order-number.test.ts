// Rule 1 against a real Postgres (TEST_DATABASE_URL, default: local blanchisserie_test).
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { allocateOrderNumber } from "@/lib/order-number";

let tenantId = "";
let branchId = "";
let customerId = "";
let userId = "";

beforeAll(async () => {
  const t = await prisma.tenant.create({ data: { name: "Test", slug: `t-${Date.now()}`, firstOrderNumber: 5000 } });
  tenantId = t.id;
  branchId = (await prisma.branch.create({ data: { tenantId, name: "B" } })).id;
  customerId = (await prisma.customer.create({ data: { tenantId, name: "C", phone: "22000000" } })).id;
  userId = (await prisma.user.create({ data: { tenantId, name: "U", role: "RECEPTION" } })).id;
  await prisma.orderCounter.create({ data: { tenantId, nextNumber: t.firstOrderNumber } });
});

afterAll(async () => {
  await prisma.order.deleteMany({ where: { tenantId } });
  await prisma.orderCounter.deleteMany({ where: { tenantId } });
  await prisma.user.deleteMany({ where: { tenantId } });
  await prisma.customer.deleteMany({ where: { tenantId } });
  await prisma.branch.deleteMany({ where: { tenantId } });
  await prisma.tenant.delete({ where: { id: tenantId } });
  await prisma.$disconnect();
});

describe("order numbers (rule 1)", () => {
  it("20 concurrent creations get 20 unique, gap-free numbers", async () => {
    const create = () =>
      prisma.$transaction(async (tx) => {
        const orderNumber = await allocateOrderNumber(tx, tenantId);
        return tx.order.create({
          data: { tenantId, branchId, customerId, createdById: userId, orderNumber, dueAt: new Date(), total: "0" },
        });
      });
    const orders = await Promise.all(Array.from({ length: 20 }, create));
    const numbers = orders.map((o) => o.orderNumber).sort((a, b) => a - b);
    expect(numbers).toEqual(Array.from({ length: 20 }, (_, i) => 5000 + i));
  });

  it("a rolled-back order does not burn a number", async () => {
    await expect(
      prisma.$transaction(async (tx) => {
        await allocateOrderNumber(tx, tenantId);
        throw new Error("boom");
      }),
    ).rejects.toThrow("boom");
    const next = await prisma.$transaction((tx) => allocateOrderNumber(tx, tenantId));
    expect(next).toBe(5020);
  });
});
