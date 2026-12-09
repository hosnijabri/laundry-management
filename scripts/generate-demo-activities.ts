import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });

async function main() {
  const tenant = await prisma.tenant.findUnique({ where: { slug: "yasmine" } });
  if (!tenant) throw new Error('Refusing to add sample activity: demo tenant "yasmine" was not found.');

  const [branch, customers, staff, service, garment, counter] = await Promise.all([
    prisma.branch.findFirst({ where: { tenantId: tenant.id } }),
    prisma.customer.findMany({ where: { tenantId: tenant.id }, take: 25, orderBy: { createdAt: "asc" } }),
    prisma.user.findMany({ where: { tenantId: tenant.id, active: true, role: { in: ["RECEPTION", "WORKER"] } }, orderBy: { name: "asc" } }),
    prisma.service.findFirst({ where: { tenantId: tenant.id, active: true }, orderBy: { sortOrder: "asc" } }),
    prisma.garmentType.findFirst({ where: { tenantId: tenant.id, active: true }, orderBy: { sortOrder: "asc" } }),
    prisma.orderCounter.findUnique({ where: { tenantId: tenant.id } }),
  ]);
  if (!branch || !customers.length || staff.length < 2 || !service || !garment || !counter) {
    throw new Error("Demo shop is missing the branch, customers, staff, service, garment, or order counter needed for sample data.");
  }

  const workers = staff.filter((u) => u.role === "WORKER");
  const reception = staff.find((u) => u.role === "RECEPTION") ?? staff[0];
  const route = service.route;
  const fromStage = route[0] ?? "WAITING";
  const toStage = route[1] ?? fromStage;
  const startNumber = counter.nextNumber;
  const now = new Date();
  const rows: number[] = [];

  await prisma.$transaction(async (tx) => {
    for (let i = 0; i < 25; i++) {
      const orderNumber = startNumber + i;
      const receivedAt = new Date(now.getTime() - (24 * 60 + i * 17) * 60_000);
      const order = await tx.order.create({
        data: {
          tenantId: tenant.id,
          branchId: branch.id,
          orderNumber,
          customerId: customers[i % customers.length].id,
          status: "IN_PROGRESS",
          receivedAt,
          dueAt: new Date(receivedAt.getTime() + 48 * 60 * 60_000),
          total: "12.000",
          createdById: reception.id,
          items: {
            create: [{
              tenantId: tenant.id,
              itemSeq: 1,
              code: `${orderNumber}-01`,
              garmentTypeId: garment.id,
              workshopId: garment.workshopId,
              pieceName: garment.nameEn,
              serviceId: service.id,
              priceSnapshot: "12.000",
              colour: ["blue", "black", "white", "green", "red"][i % 5],
              conditions: [],
              instructions: [],
              currentStage: toStage,
            }],
          },
        },
        include: { items: true },
      });
      await tx.stageEvent.create({
        data: {
          tenantId: tenant.id,
          orderItemId: order.items[0].id,
          fromStage,
          toStage,
          userId: workers[i % workers.length].id,
          createdAt: new Date(receivedAt.getTime() + 5 * 60_000),
        },
      });
      rows.push(orderNumber);
    }
    await tx.orderCounter.update({ where: { tenantId: tenant.id }, data: { nextNumber: startNumber + 25 } });
  });

  console.log(`Added 25 sample orders and 25 garment-movement activities to demo tenant ${tenant.slug}. Order numbers ${rows[0]}–${rows.at(-1)}.`);
}

main().finally(() => prisma.$disconnect());
