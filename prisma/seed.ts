// Seed: Laundry Manager demo shop with staff, catalogue and ~25 orders spread over the last 14 days.
// Run: npx prisma db seed   (wipes the tenant "yasmine" first, so it is safe to re-run)
import "dotenv/config";
import bcrypt from "bcryptjs";
import { prisma } from "../src/lib/db";
import type { Stage } from "../src/generated/prisma/client";
import {
  SERVICE_ROUTES,
  deriveStatus,
  fromMillimes,
  garmentCode,
  itemPriceMillimes,
  splitByShares,
  type ServiceCode,
} from "../src/lib/rules";
import { DEFAULT_SHOP_TEXTS } from "../src/lib/shop-texts";

const H = 3600_000;
const D = 24 * H;
const now = Date.now();

const CREDENTIALS = {
  owner: { email: "owner@example.com", password: "Demo-Owner-2026!", pin: "9999" },
  reception: { pin: "1111" },
  worker1: { pin: "2222" },
  worker2: { pin: "3333" },
  worker3: { pin: "4444" },
  driver: { pin: "5555" },
};

type GT = {
  key: string;
  ar: string;
  fr: string;
  en: string;
  icon: string;
  base: number; // millimes, WASH_IRON
  big?: boolean; // processed at the duvets/curtains/carpets workshop
  pieces?: { ar: string; fr: string; en: string; share: number }[];
};

const GARMENTS: GT[] = [
  { key: "shirt", ar: "قميص", fr: "Chemise", en: "Shirt", icon: "shirt", base: 3000 },
  { key: "trousers", ar: "سروال", fr: "Pantalon", en: "Trousers", icon: "trousers", base: 3500 },
  {
    key: "suit",
    ar: "بدلة",
    fr: "Costume",
    en: "Suit",
    icon: "suit",
    base: 12000,
    pieces: [
      { ar: "جاكيت بدلة", fr: "Veste de costume", en: "Suit jacket", share: 0.6 },
      { ar: "سروال بدلة", fr: "Pantalon de costume", en: "Suit trousers", share: 0.4 },
    ],
  },
  { key: "dress", ar: "فستان", fr: "Robe", en: "Dress", icon: "dress", base: 8000 },
  { key: "jacket", ar: "جاكيت", fr: "Veste", en: "Jacket", icon: "jacket", base: 7000 },
  { key: "coat", ar: "معطف", fr: "Manteau", en: "Coat", icon: "coat", base: 9000 },
  { key: "jebba", ar: "جبّة", fr: "Jebba", en: "Jebba", icon: "jebba", base: 10000 },
  { key: "tshirt", ar: "تي شيرت", fr: "T-shirt", en: "T-shirt", icon: "tshirt", base: 2500 },
  { key: "duvet", ar: "غطاء سرير", fr: "Couette", en: "Duvet", icon: "duvet", base: 15000, big: true },
  { key: "curtain", ar: "ستار", fr: "Rideau", en: "Curtain", icon: "curtain", base: 12000, big: true },
  { key: "carpet", ar: "زربية", fr: "Tapis", en: "Carpet", icon: "carpet", base: 20000, big: true },
];

const SERVICES: { code: ServiceCode; ar: string; fr: string; en: string; factor: number }[] = [
  { code: "WASH_IRON", ar: "غسيل + كيّ", fr: "Lavage + repassage", en: "Wash + iron", factor: 1 },
  { code: "DRY_CLEAN", ar: "تنظيف جاف", fr: "Nettoyage à sec", en: "Dry clean", factor: 1.5 },
  { code: "IRON_ONLY", ar: "كيّ فقط", fr: "Repassage seul", en: "Iron only", factor: 0.5 },
  { code: "WASH_FOLD", ar: "غسيل + طيّ", fr: "Lavage + pliage", en: "Wash + fold", factor: 0.8 },
];

const CUSTOMERS = [
  ["أمين بن علي", "20000001", "ar"],
  ["Sarra Trabelsi", "20000002", "fr"],
  ["محمد الجزيري", "20000003", "ar"],
  ["ليلى بن صالح", "20000004", "ar"],
  ["Karim Mouaddeb", "20000005", "fr"],
  ["نادية الشابي", "20000006", "ar"],
  ["Youssef Gassemi", "20000007", "fr"],
  ["هالة بن عمر", "20000008", "ar"],
  ["Mehdi Khelifi", "20000009", "fr"],
  ["سلمى العياري", "20000010", "ar"],
  ["Hôtel Demo", "71000011", "fr"],
] as const;

const COLOURS = ["white", "black", "blue", "grey", "beige", "navy", "red"];

type Target = Stage | "HOLD";
type Spec = {
  daysAgo: number;
  hour: number;
  c: number;
  items: string[];
  target: Target;
  svc?: ServiceCode;
  express?: boolean;
  readyDaysAgo?: number;
  rack?: string;
  paid?: "full" | "deposit" | "none";
};

const SPECS: Spec[] = [
  // collected over the last two weeks (drives revenue/turnaround reports)
  { daysAgo: 14, hour: 9, c: 0, items: ["shirt", "trousers"], target: "COLLECTED", readyDaysAgo: 12, paid: "full" },
  { daysAgo: 13, hour: 11, c: 1, items: ["dress"], target: "COLLECTED", svc: "DRY_CLEAN", readyDaysAgo: 11 },
  { daysAgo: 12, hour: 10, c: 2, items: ["suit"], target: "COLLECTED", svc: "DRY_CLEAN", readyDaysAgo: 10, paid: "deposit" },
  { daysAgo: 11, hour: 15, c: 3, items: ["shirt", "shirt", "shirt"], target: "COLLECTED", readyDaysAgo: 9 },
  { daysAgo: 10, hour: 9, c: 4, items: ["jacket", "trousers"], target: "COLLECTED", readyDaysAgo: 8, paid: "full" },
  { daysAgo: 9, hour: 12, c: 5, items: ["tshirt", "tshirt", "shirt"], target: "COLLECTED", svc: "WASH_FOLD", readyDaysAgo: 8 },
  { daysAgo: 8, hour: 16, c: 6, items: ["coat"], target: "COLLECTED", svc: "DRY_CLEAN", readyDaysAgo: 6 },
  { daysAgo: 7, hour: 10, c: 7, items: ["jebba"], target: "COLLECTED", readyDaysAgo: 5, paid: "full" },
  { daysAgo: 6, hour: 11, c: 8, items: ["duvet"], target: "COLLECTED", svc: "WASH_FOLD", readyDaysAgo: 4 },
  { daysAgo: 5, hour: 9, c: 9, items: ["shirt", "trousers", "trousers"], target: "COLLECTED", readyDaysAgo: 3 },
  { daysAgo: 4, hour: 14, c: 0, items: ["curtain", "curtain"], target: "COLLECTED", readyDaysAgo: 2, paid: "deposit" },
  { daysAgo: 3, hour: 10, c: 1, items: ["shirt"], target: "COLLECTED", svc: "IRON_ONLY", readyDaysAgo: 2.5, paid: "full" },
  { daysAgo: 2, hour: 9, c: 2, items: ["dress", "jacket"], target: "COLLECTED", svc: "DRY_CLEAN", readyDaysAgo: 1 },
  { daysAgo: 1, hour: 9, c: 3, items: ["tshirt", "tshirt"], target: "COLLECTED", svc: "WASH_FOLD", readyDaysAgo: 0.6 },
  // ready on racks (two waiting 7+ days)
  { daysAgo: 13, hour: 10, c: 4, items: ["shirt", "shirt", "trousers"], target: "READY", readyDaysAgo: 11, rack: "A-03" },
  { daysAgo: 10, hour: 16, c: 5, items: ["dress", "jacket"], target: "READY", svc: "DRY_CLEAN", readyDaysAgo: 8, rack: "A-07", paid: "deposit" },
  { daysAgo: 4, hour: 11, c: 6, items: ["shirt", "shirt", "shirt", "shirt", "tshirt"], target: "READY", readyDaysAgo: 1.5, rack: "B-12", paid: "full" },
  // in the workshop
  { daysAgo: 3, hour: 9, c: 7, items: ["coat", "trousers"], target: "QC", svc: "DRY_CLEAN" },
  { daysAgo: 3, hour: 12, c: 8, items: ["shirt", "shirt", "trousers", "trousers"], target: "HOLD" },
  { daysAgo: 2, hour: 17, c: 9, items: ["curtain", "curtain"], target: "DRYING" },
  { daysAgo: 1, hour: 10, c: 0, items: ["dress"], target: "DRY_CLEANING", svc: "DRY_CLEAN", express: true, paid: "full" },
  { daysAgo: 1, hour: 15, c: 1, items: ["shirt", "tshirt", "tshirt"], target: "WASHING" },
  { daysAgo: 1, hour: 18, c: 2, items: ["jacket", "trousers"], target: "IRONING" },
  { daysAgo: 1, hour: 19, c: 6, items: ["shirt", "trousers", "carpet"], target: "WASHING" },
  { daysAgo: 0, hour: -3, c: 3, items: ["suit", "shirt"], target: "WAITING", paid: "deposit" },
  { daysAgo: 0, hour: -2, c: 4, items: ["jacket"], target: "WAITING", svc: "IRON_ONLY", express: true },
  { daysAgo: 0, hour: -1, c: 5, items: ["shirt", "shirt", "trousers"], target: "WAITING" },
  // business client: on the monthly invoice, nothing paid at the counter
  { daysAgo: 0, hour: -5, c: 10, items: ["duvet", "duvet", "curtain"], target: "WASHING", paid: "none" },
  { daysAgo: 0, hour: -4, c: 10, items: ["shirt", "shirt", "shirt", "shirt"], target: "WAITING", paid: "none" },
];

async function wipe(tenantId: string) {
  const w = { where: { tenantId } };
  await prisma.loyaltyRedemption.deleteMany(w);
  await prisma.bonusAward.deleteMany(w);
  await prisma.auditLog.deleteMany(w);
  await prisma.notificationLog.deleteMany(w);
  await prisma.supplyMovement.deleteMany(w);
  await prisma.supplyItem.deleteMany(w);
  await prisma.expense.deleteMany(w);
  await prisma.expenseCategory.deleteMany(w);
  await prisma.delivery.deleteMany(w);
  await prisma.standingPickup.deleteMany(w);
  await prisma.payment.deleteMany(w);
  await prisma.cashSession.deleteMany(w);
  await prisma.note.deleteMany(w);
  await prisma.issue.deleteMany(w);
  await prisma.stageEvent.deleteMany(w);
  await prisma.garmentPhoto.deleteMany(w);
  await prisma.orderItem.deleteMany(w);
  await prisma.customerPack.deleteMany(w);
  await prisma.packPlan.deleteMany(w);
  await prisma.order.deleteMany(w);
  await prisma.orderCounter.deleteMany(w);
  await prisma.price.deleteMany(w);
  await prisma.service.deleteMany(w);
  await prisma.garmentType.deleteMany(w);
  await prisma.invoice.deleteMany(w);
  await prisma.customer.deleteMany(w);
  await prisma.user.deleteMany(w);
  await prisma.workshop.deleteMany(w);
  await prisma.branch.deleteMany(w);
  await prisma.tenant.delete({ where: { id: tenantId } });
}

async function main() {
  const existing = await prisma.tenant.findUnique({ where: { slug: "yasmine" } });
  if (existing) await wipe(existing.id);

  const tenant = await prisma.tenant.create({
    data: {
      name: "Laundry Manager",
      slug: "yasmine",
      firstOrderNumber: 1001,
      phone: "71 234 567",
      address: "12 Rue de Marseille, Tunis",
      openingHours: "8:00–19:00",
      taxId: "0987654/A/N/000",
      deliveryFee: "3.000",
      dailyCapacity: 30,
      messages: DEFAULT_SHOP_TEXTS,
    },
  });
  const tenantId = tenant.id;
  const branch = await prisma.branch.create({
    data: { tenantId, name: "Tunis centre", phone: tenant.phone, address: tenant.address },
  });

  const mainWs = await prisma.workshop.create({
    data: { tenantId, nameAr: "المغسلة", nameFr: "Blanchisserie", nameEn: "Main laundry", sortOrder: 0 },
  });
  const bigWs = await prisma.workshop.create({
    data: { tenantId, nameAr: "ورشة الأغطية والستائر والزرابي", nameFr: "Atelier couettes, rideaux et tapis", nameEn: "Duvets, curtains & carpets", sortOrder: 1 },
  });

  const hash = (s: string) => bcrypt.hash(s, 10);
  const owner = await prisma.user.create({
    data: {
      tenantId,
      name: "Nour",
      email: CREDENTIALS.owner.email,
      passwordHash: await hash(CREDENTIALS.owner.password),
      pinHash: await hash(CREDENTIALS.owner.pin),
      role: "OWNER",
    },
  });
  const reception = await prisma.user.create({
    data: { tenantId, name: "Sami", pinHash: await hash(CREDENTIALS.reception.pin), role: "RECEPTION" },
  });
  const w1 = await prisma.user.create({
    data: { tenantId, name: "Mouna", pinHash: await hash(CREDENTIALS.worker1.pin), role: "WORKER", workshopId: mainWs.id },
  });
  const w2 = await prisma.user.create({
    data: { tenantId, name: "Hichem", pinHash: await hash(CREDENTIALS.worker2.pin), role: "WORKER", locale: "fr", workshopId: mainWs.id },
  });
  const w3 = await prisma.user.create({
    data: { tenantId, name: "Fethi", pinHash: await hash(CREDENTIALS.worker3.pin), role: "WORKER", workshopId: bigWs.id },
  });
  await prisma.user.create({
    data: { tenantId, name: "Karim", pinHash: await hash(CREDENTIALS.driver.pin), role: "DRIVER" },
  });
  const workers = [w1.id, w2.id];

  const services = new Map<ServiceCode, { id: string; route: Stage[] }>();
  for (const [i, s] of SERVICES.entries()) {
    const row = await prisma.service.create({
      data: {
        tenantId,
        code: s.code,
        nameAr: s.ar,
        nameFr: s.fr,
        nameEn: s.en,
        route: SERVICE_ROUTES[s.code] as Stage[],
        priceMultiplier: 1,
        sortOrder: i,
      },
    });
    services.set(s.code, { id: row.id, route: row.route });
  }

  const types = new Map<string, { id: string; gt: GT; price: Map<ServiceCode, number>; workshopId: string }>();
  for (const [i, g] of GARMENTS.entries()) {
    const row = await prisma.garmentType.create({
      data: {
        tenantId,
        nameAr: g.ar,
        nameFr: g.fr,
        nameEn: g.en,
        icon: g.icon,
        workshopId: g.big ? bigWs.id : mainWs.id,
        pieces: (g.pieces ?? []).map((p) => ({ nameAr: p.ar, nameFr: p.fr, nameEn: p.en, share: p.share })),
        sortOrder: i,
      },
    });
    const price = new Map<ServiceCode, number>();
    for (const s of SERVICES) {
      const amount = Math.round((g.base * s.factor) / 100) * 100; // round to 0.1 TND
      price.set(s.code, amount);
      await prisma.price.create({
        data: {
          tenantId,
          garmentTypeId: row.id,
          serviceId: services.get(s.code)!.id,
          amount: fromMillimes(amount),
          validFrom: new Date(now - 90 * D),
        },
      });
    }
    types.set(g.key, { id: row.id, gt: g, price, workshopId: row.workshopId });
  }

  const customers = [];
  for (const [name, phone, locale] of CUSTOMERS) {
    customers.push(
      await prisma.customer.create({ data: { tenantId, name, phone, locale, createdAt: new Date(now - 60 * D) } }),
    );
  }
  await prisma.customer.update({
    where: { id: customers[10].id },
    data: { isBusiness: true, discountPercent: 15, taxId: "1234567/B/M/000", address: "Avenue Habib Bourguiba, Tunis" },
  });

  // Prepaid packs reception can sell.
  await prisma.packPlan.create({
    data: {
      tenantId,
      nameAr: "باقة 10 قمصان",
      nameFr: "Forfait 10 chemises",
      nameEn: "10-shirt pack",
      price: "25.000",
      quota: 10,
      validDays: 60,
      garmentTypeIds: [types.get("shirt")!.id],
      serviceIds: [],
      sortOrder: 0,
    },
  });
  await prisma.packPlan.create({
    data: { tenantId, nameAr: "اشتراك شهري 30 قطعة", nameFr: "Abonnement mensuel 30 articles", nameEn: "Monthly subscription, 30 garments", price: "90.000", quota: 30, validDays: 30, garmentTypeIds: [], serviceIds: [], sortOrder: 1 },
  });

  // Shop supplies: two of them below their minimum, so the alert shows.
  for (const [name, unit, quantity, minQuantity] of [
    ["Lessive liquide", "L", "24", "10"],
    ["Assouplissant", "L", "3", "5"],
    ["Cintres", "pièce", "180", "100"],
    ["Sacs plastique", "pièce", "40", "50"],
  ]) {
    await prisma.supplyItem.create({ data: { tenantId, name, unit, quantity, minQuantity } });
  }

  const cats = [
    ["منظفات", "Produits de nettoyage", "Detergents"],
    ["كهرباء", "Électricité", "Electricity"],
    ["ماء", "Eau", "Water"],
    ["إيجار", "Loyer", "Rent"],
    ["رواتب", "Salaires", "Salaries"],
    ["صيانة", "Maintenance", "Maintenance"],
    ["أكياس وبطاقات", "Sacs et étiquettes", "Bags and tags"],
  ];
  const catRows = [];
  for (const [ar, fr, en] of cats) {
    catRows.push(await prisma.expenseCategory.create({ data: { tenantId, nameAr: ar, nameFr: fr, nameEn: en } }));
  }

  // Cash: yesterday's session closed, today's open.
  const today0 = new Date();
  today0.setHours(0, 0, 0, 0);
  const t0 = today0.getTime();
  const prevSession = await prisma.cashSession.create({
    data: {
      tenantId,
      branchId: branch.id,
      openedById: reception.id,
      openingAmount: "50.000",
      openedAt: new Date(t0 - D + 8 * H),
    },
  });
  const todaySession = await prisma.cashSession.create({
    data: {
      tenantId,
      branchId: branch.id,
      openedById: reception.id,
      openingAmount: "50.000",
      openedAt: new Date(t0 + 7.5 * H),
    },
  });
  const sessionFor = (t: number) =>
    t >= t0 + 7.5 * H ? todaySession.id : t >= t0 - D + 8 * H ? prevSession.id : null;

  let orderNumber = tenant.firstOrderNumber;
  const sorted = SPECS.map((s) => ({
    ...s,
    created: s.daysAgo === 0 ? now + s.hour * H : t0 - s.daysAgo * D + s.hour * H,
  })).sort((a, b) => a.created - b.created);

  for (const [k, s] of sorted.entries()) {
    const svcCode = s.svc ?? "WASH_IRON";
    const svc = services.get(svcCode)!;
    const receivedAt = new Date(s.created);
    const dueAt = new Date(s.created + (s.express ? 1 : 2) * D);
    const finished = s.target === "READY" || s.target === "COLLECTED";
    const readyAt = finished ? new Date(Math.min(now - 0.5 * H, t0 - (s.readyDaysAgo ?? 0) * D + 13 * H)) : null;
    const collectedAt =
      s.target === "COLLECTED" ? new Date(Math.min(now - 0.2 * H, readyAt!.getTime() + (3 + (k % 5)) * H)) : null;

    // items
    type Row = { gt: GT; typeId: string; workshopId: string; piece: string; price: number; setGroup: string | null };
    const rows: Row[] = [];
    for (const key of s.items) {
      const t = types.get(key)!;
      const total = itemPriceMillimes(t.price.get(svcCode)!, 1, !!s.express);
      if (t.gt.pieces?.length) {
        const parts = splitByShares(total, t.gt.pieces.map((p) => p.share));
        const group = `${orderNumber}-${rows.length + 1}`;
        t.gt.pieces.forEach((p, i) => rows.push({ gt: t.gt, typeId: t.id, workshopId: t.workshopId, piece: p.ar, price: parts[i], setGroup: group }));
      } else rows.push({ gt: t.gt, typeId: t.id, workshopId: t.workshopId, piece: t.gt.ar, price: total, setGroup: null });
    }
    const total = rows.reduce((a, r) => a + r.price, 0);
    const paidMode = s.paid ?? (k % 3 === 0 ? "full" : "none");
    const upfront = paidMode === "full" ? total : paidMode === "deposit" ? Math.round(total / 2000) * 1000 : 0;
    const paidAtCollect = s.target === "COLLECTED" ? total - upfront : 0;

    const target: Stage = s.target === "HOLD" ? "IRONING" : finished ? "QC" : (s.target as Stage);
    const itemsData = rows.map((r, i) => ({
      tenantId,
      itemSeq: i + 1,
      code: garmentCode(orderNumber, i + 1),
      garmentTypeId: r.typeId,
      workshopId: r.workshopId,
      pieceName: r.piece,
      serviceId: svc.id,
      priceSnapshot: fromMillimes(r.price),
      colour: r.gt.key === "suit" ? "black" : COLOURS[(k + i) % COLOURS.length],
      conditions: i === 0 && k % 4 === 0 ? ["stain"] : [],
      instructions: i === 0 && k % 4 === 1 ? ["no_starch"] : r.gt.key === "suit" ? ["hang"] : [],
      setGroup: r.setGroup,
      currentStage: (s.target === "COLLECTED" ? "COLLECTED" : finished ? "READY" : target) as Stage,
      onHold: s.target === "HOLD" && i === 2,
    }));
    const status = deriveStatus({ readyAt, collectedAt, items: itemsData });

    const order = await prisma.order.create({
      data: {
        tenantId,
        branchId: branch.id,
        orderNumber,
        customerId: customers[s.c].id,
        status,
        receivedAt,
        dueAt,
        express: !!s.express,
        inspected: true,
        total: fromMillimes(total),
        paid: fromMillimes(upfront + paidAtCollect),
        rackSlot: finished ? (s.rack ?? `C-${String(10 + k).padStart(2, "0")}`) : null,
        readyAt,
        collectedAt,
        collectedById: collectedAt ? reception.id : null,
        createdById: reception.id,
        items: { create: itemsData },
      },
      include: { items: true },
    });

    // stage history
    const endT = readyAt?.getTime() ?? now - 0.4 * H;
    const idx = svc.route.indexOf(target);
    for (const [j, it] of order.items.entries()) {
      const events = [];
      for (let x = 1; x <= idx; x++) {
        const t = s.created + (x / (idx + 1)) * (endT - s.created) + j * 60_000;
        events.push({
          tenantId,
          orderItemId: it.id,
          fromStage: svc.route[x - 1],
          toStage: svc.route[x],
          userId: it.workshopId === bigWs.id ? w3.id : workers[(x + j) % 2],
          createdAt: new Date(t),
        });
      }
      if (readyAt)
        events.push({ tenantId, orderItemId: it.id, fromStage: "QC" as Stage, toStage: "READY" as Stage, userId: w1.id, createdAt: readyAt });
      if (events.length) await prisma.stageEvent.createMany({ data: events });
    }

    // payments
    if (upfront > 0)
      await prisma.payment.create({
        data: {
          tenantId,
          orderId: order.id,
          amount: fromMillimes(upfront),
          method: "CASH",
          userId: reception.id,
          cashSessionId: sessionFor(s.created),
          createdAt: receivedAt,
        },
      });
    if (paidAtCollect > 0) {
      const method = k % 2 ? "CARD" : "CASH";
      await prisma.payment.create({
        data: {
          tenantId,
          orderId: order.id,
          amount: fromMillimes(paidAtCollect),
          method,
          userId: reception.id,
          cashSessionId: method === "CASH" ? sessionFor(collectedAt!.getTime()) : null,
          createdAt: collectedAt!,
        },
      });
    }

    if (s.target === "HOLD") {
      const held = order.items.find((i) => i.onHold)!;
      await prisma.issue.create({
        data: {
          tenantId,
          orderItemId: held.id,
          type: "STAIN_REMAINS",
          note: "بقعة زيت على الجيب، تحتاج معالجة ثانية",
          createdById: w2.id,
          createdAt: new Date(now - 5 * H),
        },
      });
      await prisma.note.create({
        data: {
          tenantId,
          orderId: order.id,
          userId: reception.id,
          body: "الزبون اتصل، يريده قبل يوم السبت.",
          createdAt: new Date(now - 4 * H),
        },
      });
    }
    orderNumber++;
  }

  await prisma.orderCounter.create({ data: { tenantId, nextNumber: orderNumber } });

  // close yesterday's cash session using its cash payments
  const cash = await prisma.payment.aggregate({
    where: { cashSessionId: prevSession.id, method: "CASH" },
    _sum: { amount: true },
  });
  const expected = 50 + Number(cash._sum.amount ?? 0);
  await prisma.cashSession.update({
    where: { id: prevSession.id },
    data: {
      expectedAmount: expected.toFixed(3),
      countedAmount: (expected - 1.5).toFixed(3),
      closedById: reception.id,
      closedAt: new Date(t0 - D + 19 * H),
    },
  });

  const expenses: [number, number, string][] = [
    [6, 0, "45.000"],
    [4, 6, "18.500"],
    [3, 1, "120.000"],
    [2, 5, "60.000"],
    [1, 0, "32.000"],
    [9, 3, "600.000"],
    [12, 2, "40.000"],
  ];
  for (const [daysAgo, cat, amount] of expenses) {
    await prisma.expense.create({
      data: {
        tenantId,
        branchId: branch.id,
        categoryId: catRows[cat].id,
        amount,
        date: new Date(t0 - daysAgo * D + 10 * H),
        createdById: owner.id,
      },
    });
  }

  // Deliveries: one ready order to bring back (its fee is already in the total), one pickup to fetch.
  const todayDate = new Date(Math.floor((now + H) / D) * D);
  const toReturn = await prisma.order.findFirst({ where: { tenantId, status: "READY", rackSlot: "B-12" } });
  if (toReturn) {
    await prisma.order.update({ where: { id: toReturn.id }, data: { total: { increment: "3.000" } } });
    await prisma.delivery.create({
      data: { tenantId, kind: "RETURN", customerId: toReturn.customerId, orderId: toReturn.id, address: "5 Rue Ibn Khaldoun, La Marsa", scheduledFor: todayDate, fee: "3.000", createdById: reception.id },
    });
  }
  await prisma.delivery.create({
    data: { tenantId, kind: "PICKUP", customerId: customers[2].id, address: "Résidence Les Jasmins, Ariana", note: "Appeler avant d'arriver", scheduledFor: todayDate, fee: "3.000", createdById: reception.id },
  });

  console.log("\nSeed complete — Laundry Manager");
  console.log("────────────────────────────────────────");
  console.log(`Owner     email ${CREDENTIALS.owner.email}  password ${CREDENTIALS.owner.password}  (PIN ${CREDENTIALS.owner.pin})`);
  console.log(`Reception Sami    PIN ${CREDENTIALS.reception.pin}`);
  console.log(`Worker    Mouna   PIN ${CREDENTIALS.worker1.pin}`);
  console.log(`Worker    Hichem  PIN ${CREDENTIALS.worker2.pin}`);
  console.log(`Worker    Fethi   PIN ${CREDENTIALS.worker3.pin}  (duvets, curtains & carpets workshop)`);
  console.log(`Driver    Karim   PIN ${CREDENTIALS.driver.pin}`);
  console.log(`Orders    ${tenant.firstOrderNumber}–${orderNumber - 1}\n`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
