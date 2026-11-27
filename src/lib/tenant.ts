import "server-only";
import { cookies } from "next/headers";
import { prisma } from "@/lib/db";

export const TENANT_COOKIE = "tenant";

/** Tenant for the shared-device PIN screen: the one this device last logged into, else the default. */
export async function getDeviceTenant() {
  const slug = (await cookies()).get(TENANT_COOKIE)?.value ?? process.env.DEFAULT_TENANT_SLUG;
  const bySlug = slug ? await prisma.tenant.findUnique({ where: { slug } }) : null;
  return bySlug ?? prisma.tenant.findFirst({ orderBy: { createdAt: "asc" } });
}
