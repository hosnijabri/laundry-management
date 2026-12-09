// Loyalty points. Customers earn points on money they actually pay, prepaid packs included (refunds take points back),
// and spend a fixed bundle of points for a fixed discount on an unpaid order. Business clients
// (monthly invoices) are left out: their prices are already negotiated.
import type { TenantTx } from "@/lib/db";
import { toMillimes } from "@/lib/rules";

export type LoyaltyRules = {
  enabled: boolean;
  /** Points for each full dinar paid. */
  perDinar: number;
  /** Points one reward costs. */
  rewardPoints: number;
  /** Discount one reward gives, "5.000". */
  rewardValue: string;
};

export const DEFAULT_LOYALTY: LoyaltyRules = { enabled: true, perDinar: 1, rewardPoints: 100, rewardValue: "5.000" };

const int = (v: unknown, min: number, max: number, fallback: number) =>
  typeof v === "number" && Number.isInteger(v) && v >= min && v <= max ? v : fallback;

/** Stored JSON (possibly partial or old) → complete, valid rules. */
export function loyaltyRules(json: unknown): LoyaltyRules {
  const j = (json && typeof json === "object" ? json : {}) as Record<string, unknown>;
  return {
    enabled: typeof j.enabled === "boolean" ? j.enabled : DEFAULT_LOYALTY.enabled,
    perDinar: int(j.perDinar, 0, 100, DEFAULT_LOYALTY.perDinar),
    rewardPoints: int(j.rewardPoints, 1, 100_000, DEFAULT_LOYALTY.rewardPoints),
    rewardValue: typeof j.rewardValue === "string" && /^\d{1,7}(\.\d{1,3})?$/.test(j.rewardValue) && Number(j.rewardValue) > 0 ? j.rewardValue : DEFAULT_LOYALTY.rewardValue,
  };
}

/** Points earned on a paid amount (millimes). Partial dinars don't count. */
export const pointsFor = (paidMillimes: number, rules: LoyaltyRules) => Math.max(0, Math.floor((paidMillimes * rules.perDinar) / 1000));

/** Discount (millimes) one reward gives on an order with this balance: the reward value, capped at what is left to pay. */
export const rewardOn = (balanceMillimes: number, rules: LoyaltyRules) => Math.max(0, Math.min(toMillimes(rules.rewardValue), balanceMillimes));

export type LoyaltyStatus = { points: number; earned: number; spent: number; rewards: number; toNext: number };

export function statusFrom(earned: number, spent: number, rules: LoyaltyRules): LoyaltyStatus {
  const points = Math.max(0, earned - spent);
  return { points, earned, spent, rewards: Math.floor(points / rules.rewardPoints), toNext: rules.rewardPoints - (points % rules.rewardPoints) };
}

/** A customer's points, or null when loyalty is off or the customer is a business client. */
export async function loyaltyStatus(db: TenantTx, customer: { id: string; isBusiness: boolean }, rules: LoyaltyRules): Promise<LoyaltyStatus | null> {
  if (!rules.enabled || customer.isBusiness) return null;
  const [paid, spent] = await Promise.all([
    // Orders and prepaid packs both count: a pack customer's garments cost nothing at the counter.
    db.payment.aggregate({ where: { OR: [{ order: { customerId: customer.id } }, { customerPack: { customerId: customer.id } }] }, _sum: { amount: true } }),
    db.loyaltyRedemption.aggregate({ where: { customerId: customer.id }, _sum: { points: true } }),
  ]);
  return statusFrom(pointsFor(toMillimes(paid._sum.amount ?? 0), rules), spent._sum.points ?? 0, rules);
}
