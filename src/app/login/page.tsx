import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { prisma } from "@/lib/db";
import { PIN_LOGIN_ROLES } from "@/auth";
import { getCurrentUser } from "@/lib/session";
import { getDeviceTenant } from "@/lib/tenant";
import { homeFor } from "@/lib/permissions";
import { LoginPanel } from "./login-panel";
import { LocaleSwitch, ThemeToggle } from "@/components/shell";

export const metadata = { title: "Login" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const user = await getCurrentUser();
  if (user) redirect(homeFor(user.role));
  const t = await getTranslations();
  const { locked } = await searchParams;
  const tenant = await getDeviceTenant();
  const staff = tenant
    ? await prisma.user.findMany({
        where: { tenantId: tenant.id, active: true, pinHash: { not: null }, role: { in: [...PIN_LOGIN_ROLES] } },
        select: { id: true, name: true, role: true },
        orderBy: [{ role: "asc" }, { name: "asc" }],
      })
    : [];
  return (
    <div className="flex min-h-dvh flex-col">
      <div className="flex justify-end gap-2 p-4">
        <LocaleSwitch />
        <ThemeToggle />
      </div>
      <main className="mx-auto w-full max-w-md flex-1 px-4 pb-10">
        <div className="mb-6 text-center">
          <h1 className="text-2xl font-bold">{tenant?.name ?? "Blanchisserie"}</h1>
          <p className="text-muted-foreground">{t("auth.subtitle")}</p>
        </div>
        <LoginPanel staff={staff.map((s) => ({ ...s, roleLabel: t(`roles.${s.role}`) }))} locked={locked === "1"} />
      </main>
    </div>
  );
}
