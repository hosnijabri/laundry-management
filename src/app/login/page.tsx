import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { prisma } from "@/lib/db";
import { PIN_LOGIN_ROLES } from "@/auth";
import { getCurrentUser } from "@/lib/session";
import { cookies } from "next/headers";
import { TENANT_COOKIE, getDeviceTenant } from "@/lib/tenant";
import { homeFor } from "@/lib/permissions";
import { LoginPanel } from "./login-panel";
import { LocaleSwitch, ThemeToggle } from "@/components/shell";
import { Bubbles } from "@/components/motion/bubbles";

export const metadata = { title: "Login" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const user = await getCurrentUser();
  if (user) redirect(homeFor(user.role));
  const t = await getTranslations();
  const { locked } = await searchParams;
  const tenant = await getDeviceTenant();
  // Staff names and PIN buttons only on the shop's own devices (where someone has signed in before), never for
  // a stranger who types /login. The owner's first password sign-in on a new device turns them on there.
  const trusted = (await cookies()).has(TENANT_COOKIE);
  const staff = tenant && trusted
    ? await prisma.user.findMany({
        where: { tenantId: tenant.id, active: true, pinHash: { not: null }, role: { in: [...PIN_LOGIN_ROLES] } },
        select: { id: true, name: true, role: true },
        orderBy: [{ role: "asc" }, { name: "asc" }],
      })
    : [];
  return (
    <div className="relative flex min-h-dvh flex-col">
      <div aria-hidden className="pointer-events-none fixed inset-0 -z-10">
        <Bubbles count={16} rise={520} />
      </div>
      <div className="flex justify-end gap-2 p-4">
        <LocaleSwitch />
        <ThemeToggle />
      </div>
      <main className="mx-auto w-full max-w-md flex-1 px-4 pb-10">
        <div className="rise mb-28 text-center sm:mb-30">
          <h1 className="text-3xl font-bold tracking-tight">{tenant?.name ?? "Laundry Manager"}</h1>
          <p className="text-muted-foreground">{t("auth.subtitle")}</p>
        </div>
        <LoginPanel staff={staff.map((s) => ({ ...s, roleLabel: t(`roles.${s.role}`) }))} locked={locked === "1"} trusted={trusted} />
        <p className="mt-6 text-center text-sm">
          <Link href="/client" className="inline-flex min-h-11 items-center px-3 font-semibold text-primary underline-offset-4 hover:underline">
            {t("auth.customerLink")}
          </Link>
        </p>
      </main>
    </div>
  );
}
