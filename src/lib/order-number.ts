import { RuleError } from "@/lib/rules";

type RawTx = { $queryRaw<T>(query: TemplateStringsArray, ...values: unknown[]): Promise<T> };

/**
 * Rule 1: atomic, gap-free order numbers. Must run inside the transaction that creates the order,
 * so a rolled-back order also rolls back its number. Never MAX()+1.
 */
export async function allocateOrderNumber(tx: RawTx, tenantId: string): Promise<number> {
  const rows = await tx.$queryRaw<{ n: number }[]>`
    UPDATE "OrderCounter" SET "nextNumber" = "nextNumber" + 1
    WHERE "tenantId" = ${tenantId}::uuid
    RETURNING "nextNumber" - 1 AS n`;
  if (!rows.length) throw new RuleError("counter_missing");
  return Number(rows[0].n);
}
