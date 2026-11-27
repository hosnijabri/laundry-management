import { getLocale, getTranslations } from "next-intl/server";
import { requirePage } from "@/lib/session";
import { tenantDb } from "@/lib/db";
import { nameOf } from "@/i18n/config";
import { PageHeader, Pill } from "@/components/bits";
import { WorkshopBoard } from "./board";

export const metadata = { title: "Workshop" };

export default async function WorkshopPage() {
  const user = await requirePage("garment.move");
  const t = await getTranslations();
  const ws = user.workshopId ? await tenantDb(user.tenantId).workshop.findFirst({ where: { id: user.workshopId } }) : null;
  return (
    <>
      <PageHeader title={t("workshop.title")}>{ws ? <Pill tone="info">{nameOf(ws, await getLocale())}</Pill> : null}</PageHeader>
      <WorkshopBoard />
    </>
  );
}
