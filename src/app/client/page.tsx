import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { getLocale } from "next-intl/server";
import { prisma, tenantDb } from "@/lib/db";
import { getDeviceTenant } from "@/lib/tenant";
import { publicCatalogue } from "@/lib/catalogue";
import { shopToday } from "@/lib/domain";
import { toMillimes } from "@/lib/rules";
import { SPACE_COOKIE } from "@/lib/portal";
import { ClientHome } from "./client-home";

export async function generateMetadata(): Promise<Metadata> {
  const tenant = await getDeviceTenant();
  return { title: { absolute: tenant?.name ?? "Laundry" }, manifest: "/client.webmanifest" };
}

export default async function ClientPage() {
  // A customer who already opened their page on this phone goes straight back to it.
  const token = (await cookies()).get(SPACE_COOKIE)?.value;
  if (token && /^[0-9a-f-]{36}$/i.test(token)) {
    const mine = await prisma.customer.findUnique({ where: { portalToken: token }, select: { id: true } });
    if (mine) redirect(`/c/${token}`);
  }
  const tenant = await getDeviceTenant();
  if (!tenant) notFound();
  const locale = await getLocale();
  const catalogue = await publicCatalogue(tenantDb(tenant.id), locale);
  return (
    <ClientHome
      today={shopToday()}
      shop={{ name: tenant.name, phone: tenant.phone, address: tenant.address, hours: tenant.openingHours, feeM: toMillimes(tenant.deliveryFee) }}
      {...catalogue}
    />
  );
}
