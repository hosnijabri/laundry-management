// Zod schemas shared by client forms and server actions.
import { z } from "zod";
import { CONDITIONS, COLOURS, INSTRUCTIONS, STAGES } from "@/lib/rules";

export const moneyString = z
  .string()
  .trim()
  .regex(/^\d{1,7}(\.\d{1,3})?$/, "money");
const pin = z.string().regex(/^\d{4}$/, "pin");
const colour = z.string().refine((c) => c in COLOURS, "colour");

export const newOrderItemSchema = z.object({
  garmentTypeId: z.uuid(),
  serviceId: z.uuid(),
  colour,
  conditions: z.array(z.enum(CONDITIONS)).max(CONDITIONS.length),
  instructions: z.array(z.enum(INSTRUCTIONS)).max(INSTRUCTIONS.length),
  note: z.string().trim().max(200).optional(),
  brand: z.string().trim().max(60).optional(),
  priceOverride: moneyString.optional(),
});

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const newOrderSchema = z.object({
  customer: z.union([
    z.object({ id: z.uuid() }),
    z.object({ name: z.string().trim().min(1).max(100), phone: z.string().trim().min(8).max(20) }),
  ]),
  items: z.array(newOrderItemSchema).min(1).max(100),
  express: z.boolean(),
  dueAt: z.iso.datetime().optional(),
  payment: z.object({
    mode: z.enum(["now", "deposit", "later"]),
    method: z.enum(["CASH", "CARD"]),
    amount: moneyString.optional(),
  }),
  paperTicketNo: z.string().trim().max(20).optional(),
  inspected: z.boolean(),
  discount: moneyString.optional(),
  managerPin: pin.optional(),
  /** Let the customer's prepaid packs pay for the garments they cover. */
  usePacks: z.boolean().optional(),
  delivery: z
    .object({
      /** A finished PICKUP trip this order comes from. */
      pickupId: z.uuid().optional(),
      /** Bring the clothes back to the customer. */
      returnTo: z.object({ address: z.string().trim().min(5).max(200), date: isoDay }).optional(),
    })
    .optional(),
});
export type NewOrderInput = z.infer<typeof newOrderSchema>;

export const moveSchema = z.object({
  itemIds: z.array(z.uuid()).min(1).max(100),
  to: z.enum(STAGES),
  device: z.string().max(40).optional(),
});
export const undoSchema = z.object({ eventIds: z.array(z.uuid()).min(1).max(100) });
export const readySchema = z.object({
  orderId: z.uuid(),
  rackSlot: z.string().trim().min(1).max(8),
  count: z.number().int().min(1),
});
export const issueSchema = z.object({
  itemId: z.uuid(),
  type: z.enum(["DAMAGE", "STAIN_REMAINS", "MISSING", "OTHER"]),
  note: z.string().trim().max(500),
});
export const resolveSchema = z.object({
  issueId: z.uuid(),
  resolution: z.enum(["RETRY", "RETURN_AS_IS", "COMPENSATE"]),
  note: z.string().trim().max(500).optional(),
  refund: moneyString.optional(),
});
export const noteSchema = z.object({
  orderId: z.uuid(),
  orderItemId: z.uuid().optional(),
  body: z.string().trim().min(1).max(1000),
});

export const collectSchema = z.object({
  orderId: z.uuid(),
  countConfirmed: z.literal(true),
  method: z.enum(["CASH", "CARD"]),
  credit: z.boolean().default(false),
});
export const paymentSchema = z.object({
  orderId: z.uuid(),
  amount: moneyString,
  method: z.enum(["CASH", "CARD"]),
});
export const notifySchema = z.object({ orderId: z.uuid(), template: z.enum(["ticket", "ready", "reminder", "payment"]) });

export const openCashSchema = z.object({ openingAmount: moneyString });
export const closeCashSchema = z.object({ sessionId: z.uuid(), countedAmount: moneyString });

export const expenseSchema = z.object({
  categoryId: z.uuid(),
  amount: moneyString,
  date: z.iso.date(),
  note: z.string().trim().max(200).optional(),
});

const l10n = z.object({ ar: z.string().max(600), fr: z.string().max(600), en: z.string().max(600) });

export const shopSchema = z.object({
  name: z.string().trim().min(1).max(100),
  phone: z.string().trim().max(30),
  address: z.string().trim().max(200),
  openingHours: z.string().trim().max(100),
  taxId: z.string().trim().max(30),
  deliveryFee: moneyString,
  /** 0 = no limit. */
  dailyCapacity: z.number().int().min(0).max(100000),
  /** "0" = no monthly goal. */
  monthlyGoal: moneyString,
  defaultLocale: z.enum(["ar", "fr", "en"]),
  firstOrderNumber: z.number().int().min(1).max(9_999_999),
});
export const textsSchema = z.object({
  templates: z.object({ ticket: l10n, ready: l10n, reminder: l10n, payment: l10n }),
  policy: l10n,
  tracking: l10n,
});
export const staffSchema = z.object({
  id: z.uuid().optional(),
  name: z.string().trim().min(1).max(60),
  role: z.enum(["OWNER", "MANAGER", "RECEPTION", "WORKER", "DRIVER"]),
  email: z.union([z.email(), z.literal("")]).optional(),
  password: z.union([z.string().min(8).max(100), z.literal("")]).optional(),
  pin: z.union([pin, z.literal("")]).optional(),
  /** Workers only; "" = every workshop. */
  workshopId: z.union([z.uuid(), z.literal("")]).optional(),
  active: z.boolean(),
});
export const garmentTypeSchema = z.object({
  id: z.uuid().optional(),
  nameAr: z.string().trim().min(1).max(60),
  nameFr: z.string().trim().min(1).max(60),
  nameEn: z.string().trim().min(1).max(60),
  icon: z.string().max(20),
  workshopId: z.uuid(),
  sortOrder: z.number().int().min(0).max(999),
  active: z.boolean(),
  pieces: z
    .array(
      z.object({
        nameAr: z.string().trim().min(1).max(60),
        nameFr: z.string().trim().min(1).max(60),
        nameEn: z.string().trim().min(1).max(60),
        share: z.number().gt(0).max(1),
      }),
    )
    .max(5)
    .refine((p) => p.length === 0 || Math.abs(p.reduce((a, x) => a + x.share, 0) - 1) < 0.001, "shares"),
  prices: z.array(z.object({ serviceId: z.uuid(), amount: z.union([moneyString, z.literal("")]) })),
});
export const serviceSchema = z.object({
  id: z.uuid(),
  nameAr: z.string().trim().min(1).max(60),
  nameFr: z.string().trim().min(1).max(60),
  nameEn: z.string().trim().min(1).max(60),
  priceMultiplier: z.number().min(0.1).max(10),
  active: z.boolean(),
  online: z.boolean(),
});
export const categorySchema = z.object({
  id: z.uuid().optional(),
  nameAr: z.string().trim().min(1).max(60),
  nameFr: z.string().trim().min(1).max(60),
  nameEn: z.string().trim().min(1).max(60),
  active: z.boolean(),
});

/** Same shape as an expense category: names in 3 languages + active. */
export const workshopSchema = categorySchema;

export const customerSchema = z.object({
  id: z.uuid().optional(),
  name: z.string().trim().min(1).max(100),
  phone: z.string().trim().min(1).max(30),
  locale: z.enum(["ar", "fr", "en"]),
  isBusiness: z.boolean(),
  taxId: z.string().trim().max(30),
  address: z.string().trim().max(200),
  discountPercent: z.number().int().min(0).max(100),
  /** A relative who helps; both empty = none. */
  familyName: z.string().trim().max(60).optional(),
  familyPhone: z.string().trim().max(30).optional(),
});

export const deliveryRequestSchema = z.object({
  kind: z.enum(["PICKUP", "RETURN"]),
  customerId: z.uuid(),
  /** RETURN only: the order to bring back. */
  orderId: z.uuid().optional(),
  address: z.string().trim().min(5).max(200),
  date: isoDay,
  note: z.string().trim().max(200),
});
export const deliveryDoneSchema = z.object({ id: z.uuid(), method: z.enum(["CASH", "CARD"]) });
export const deliveryIdSchema = z.object({ id: z.uuid() });

const points = z.number().int().min(0).max(100);
export const bonusRulesSchema = z.object({
  points: z.object({ move: points, order: points, collect: points, delivery: points, payment: points, message: points }),
  prize: moneyString,
  period: z.enum(["week", "month"]),
  visibleToStaff: z.boolean(),
});
export const loyaltyRulesSchema = z.object({
  enabled: z.boolean(),
  perDinar: z.number().int().min(0).max(100),
  rewardPoints: z.number().int().min(1).max(100_000),
  rewardValue: moneyString.refine((v) => Number(v) > 0),
});
export const redeemSchema = z.object({ orderId: z.uuid() });
export const packPlanSchema = z.object({
  id: z.uuid().optional(),
  nameAr: z.string().trim().min(1).max(60),
  nameFr: z.string().trim().min(1).max(60),
  nameEn: z.string().trim().min(1).max(60),
  price: moneyString,
  quota: z.number().int().min(1).max(1000),
  /** 0 = never expires. */
  validDays: z.number().int().min(0).max(366),
  garmentTypeIds: z.array(z.uuid()).max(300),
  serviceIds: z.array(z.uuid()).max(50),
  sortOrder: z.number().int().min(0).max(999),
  active: z.boolean(),
});
export const sellPackSchema = z.object({ customerId: z.uuid(), planId: z.uuid(), method: z.enum(["CASH", "CARD"]) });
export const cancelPackSchema = z.object({ packId: z.uuid() });
export const awardBonusSchema = z.object({
  userId: z.uuid(),
  period: z.enum(["week", "month"]),
  /** 0 = the current period, -1 = the previous one. */
  offset: z.number().int().min(-24).max(0),
  amount: moneyString,
  note: z.string().trim().max(200),
});

// Customer page (/c/<token>): no sign-in, the secret token is the key.
export const PICKUP_SLOTS = ["morning", "afternoon", "evening"] as const;
const basketItems = z.array(z.object({ garmentTypeId: z.uuid(), serviceId: z.uuid(), qty: z.number().int().min(1).max(50) })).max(40);
/** The driver's count at the door; one order holds at most 100 garments. */
export const confirmPickupSchema = z.object({
  id: z.uuid(),
  items: basketItems.min(1).refine((l) => l.reduce((a, i) => a + i.qty, 0) <= 100, "too_many"),
});
export const portalPickupSchema = z.object({
  token: z.uuid(),
  items: basketItems.min(1),
  address: z.string().trim().min(5).max(200),
  date: isoDay,
  slot: z.enum(PICKUP_SLOTS),
  note: z.string().trim().max(200),
});
export const portalCancelSchema = z.object({ token: z.uuid(), id: z.uuid() });
export const portalShareSchema = z.object({ customerId: z.uuid(), reset: z.boolean().optional() });
export const portalQuickSchema = z.object({ token: z.uuid() });
export const standingPickupSchema = z.object({
  customerId: z.uuid(),
  weekday: z.number().int().min(0).max(6),
  slot: z.enum(PICKUP_SLOTS),
  address: z.string().trim().min(5).max(200),
});
export const standingStopSchema = z.object({ customerId: z.uuid() });
// The shop's public home page (/client).
export const mySpaceSchema = z.object({ phone: z.string().trim().min(8).max(20), order: z.string().trim().regex(/^\d{1,9}$/) });
export const publicPickupSchema = z.object({
  // Optional for newcomers: none chosen means the driver counts them at the door.
  items: basketItems.default([]),
  name: z.string().trim().min(2).max(100),
  phone: z.string().trim().min(8).max(20),
  address: z.string().trim().min(5).max(200),
  date: isoDay,
  slot: z.enum(PICKUP_SLOTS),
  note: z.string().trim().max(200),
});
