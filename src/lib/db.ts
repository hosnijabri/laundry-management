import { PrismaClient } from "@/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;

const WHERE_OPS = new Set([
  "findUnique",
  "findUniqueOrThrow",
  "findFirst",
  "findFirstOrThrow",
  "findMany",
  "count",
  "aggregate",
  "groupBy",
  "update",
  "updateMany",
  "updateManyAndReturn",
  "delete",
  "deleteMany",
]);

/**
 * Tenant-scoped client: injects tenantId into every top-level where/data.
 * Nested writes (e.g. `items: { create: [...] }`) must set tenantId themselves.
 * Raw SQL ($queryRaw/$executeRaw) is NOT scoped — always filter by tenantId by hand.
 */
export function tenantDb(tenantId: string) {
  return prisma.$extends({
    name: "tenant-scope",
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          if (model === "Tenant") return query(args);
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const a: any = args ?? {};
          if (operation === "create") a.data = { ...a.data, tenantId };
          else if (operation === "createMany" || operation === "createManyAndReturn")
            a.data = (Array.isArray(a.data) ? a.data : [a.data]).map((d: object) => ({ ...d, tenantId }));
          else if (operation === "upsert") {
            a.where = { ...a.where, tenantId };
            a.create = { ...a.create, tenantId };
          } else if (WHERE_OPS.has(operation)) a.where = { ...a.where, tenantId };
          return query(a);
        },
      },
    },
  });
}

export type TenantDb = ReturnType<typeof tenantDb>;
/** The client handed to `$transaction(async (tx) => …)` on a tenant-scoped client. */
export type TenantTx = Parameters<Parameters<TenantDb["$transaction"]>[0]>[0];
