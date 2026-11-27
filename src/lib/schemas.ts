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
