import { getLocale, getTranslations } from "next-intl/server";
import { requirePage } from "@/lib/session";
import { tenantDb } from "@/lib/db";
import { currentPrices } from "@/lib/domain";
import { shopTexts } from "@/lib/shop-texts";
import { copyDir, listBackups } from "@/lib/backup";
import { fromMillimes, toMillimes } from "@/lib/rules";
import { nameOf } from "@/i18n/config";
import { PageHeader } from "@/components/bits";
import { bonusRules } from "@/lib/bonus";
import { loyaltyRules } from "@/lib/loyalty";
import { SettingsTabs, type SettingsData } from "./settings-tabs";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const user = await requirePage("settings.manage");
  const t = await getTranslations();
  const locale = await getLocale();
  const db = tenantDb(user.tenantId);
  const [tenant, users, types, services, categories, workshops] = await Promise.all([
    db.tenant.findUniqueOrThrow({ where: { id: user.tenantId } }),
    db.user.findMany({ orderBy: [{ active: "desc" }, { name: "asc" }] }),
    db.garmentType.findMany({ orderBy: [{ sortOrder: "asc" }, { nameEn: "asc" }] }),
    db.service.findMany({ orderBy: { sortOrder: "asc" } }),
    db.expenseCategory.findMany({ orderBy: { nameEn: "asc" } }),
    db.workshop.findMany({ orderBy: [{ sortOrder: "asc" }, { nameEn: "asc" }] }),
  ]);
  const [prices, backups, plans] = await Promise.all([
    db.$transaction((tx) => currentPrices(tx, types.map((g) => g.id))),
    listBackups(),
    db.packPlan.findMany({ orderBy: [{ active: "desc" }, { sortOrder: "asc" }, { createdAt: "asc" }], include: { _count: { select: { packs: true } } } }),
  ]);

  const data: SettingsData = {
    me: user.id,
    shop: {
      name: tenant.name,
      phone: tenant.phone,
      address: tenant.address,
      openingHours: tenant.openingHours,
      taxId: tenant.taxId,
      deliveryFee: tenant.deliveryFee.toString(),
      dailyCapacity: tenant.dailyCapacity,
      monthlyGoal: fromMillimes(toMillimes(tenant.monthlyGoal)),
      defaultLocale: tenant.defaultLocale as "ar" | "fr" | "en",
      firstOrderNumber: tenant.firstOrderNumber,
    },
    texts: shopTexts(tenant.messages),
    staff: users.map((u) => ({ id: u.id, name: u.name, role: u.role, email: u.email ?? "", active: u.active, hasPin: !!u.pinHash, workshopId: u.workshopId ?? "" })),
    workshops: workshops.map((w) => ({ id: w.id, nameAr: w.nameAr, nameFr: w.nameFr, nameEn: w.nameEn, active: w.active, label: nameOf(w, locale) })),
    services: services.map((s) => ({
      id: s.id,
      code: s.code,
      nameAr: s.nameAr,
      nameFr: s.nameFr,
      nameEn: s.nameEn,
      priceMultiplier: Number(s.priceMultiplier),
      active: s.active,
      online: s.online,
      route: s.route,
      label: nameOf(s, locale),
    })),
    garments: types.map((g) => ({
      id: g.id,
      nameAr: g.nameAr,
      nameFr: g.nameFr,
      nameEn: g.nameEn,
      icon: g.icon,
      workshopId: g.workshopId,
      sortOrder: g.sortOrder,
      active: g.active,
      pieces: (Array.isArray(g.pieces) ? g.pieces : []) as SettingsData["garments"][number]["pieces"],
      prices: services.map((s) => {
        const p = prices.get(`${g.id}:${s.id}`);
        return { serviceId: s.id, amount: p ? fromMillimes(toMillimes(p.amount)) : "" };
      }),
      label: nameOf(g, locale),
    })),
    backups,
    backupCopy: copyDir() ?? "",
    copied: copyDir() ? (await listBackups(copyDir()!)).map((b) => b.name) : [],
    bonus: bonusRules(tenant.bonusRules),
    loyalty: loyaltyRules(tenant.loyaltyRules),
    packPlans: plans.map((p) => ({
      id: p.id,
      nameAr: p.nameAr,
      nameFr: p.nameFr,
      nameEn: p.nameEn,
      price: fromMillimes(toMillimes(p.price)),
      quota: p.quota,
      validDays: p.validDays,
      garmentTypeIds: p.garmentTypeIds,
      serviceIds: p.serviceIds,
      sortOrder: p.sortOrder,
      active: p.active,
      label: nameOf(p, locale),
      sold: p._count.packs,
    })),
    categories: categories.map((c) => ({ id: c.id, nameAr: c.nameAr, nameFr: c.nameFr, nameEn: c.nameEn, active: c.active, label: nameOf(c, locale) })),
  };

  return (
    <>
      <PageHeader title={t("settings.title")} />
      <SettingsTabs data={data} />
    </>
  );
}
