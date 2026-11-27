import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { z } from "zod";
import { auth } from "@/auth";
import { prisma, tenantDb, type TenantDb } from "@/lib/db";
import { can, homeFor, type Action, type Role } from "@/lib/permissions";
import { RuleError } from "@/lib/rules";

export type CurrentUser = {
  id: string;
  tenantId: string;
  name: string;
  role: Role;
  locale: string;
  /** Null = sees every workshop. */
  workshopId: string | null;
  method: "password" | "pin";
  tenant: { id: string; name: string; slug: string; phone: string; currency: string };
};

/** Re-reads the user each request so deactivation and role changes apply immediately. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const session = await auth();
  const s = session?.user;
  if (!s?.id || !s.tenantId) return null;
  const u = await prisma.user.findFirst({
    where: { id: s.id, tenantId: s.tenantId, active: true },
    include: { tenant: { select: { id: true, name: true, slug: true, phone: true, currency: true } } },
  });
  if (!u) return null;
  return { id: u.id, tenantId: u.tenantId, name: u.name, role: u.role, locale: u.locale, workshopId: u.workshopId, method: s.method, tenant: u.tenant };
});

/** For pages: redirects to /login when signed out, to the role's home when not allowed. */
export async function requirePage(action?: Action): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (action && !can(user.role, action)) redirect(homeFor(user.role));
  return user;
}

export type ActionResult<T> = { ok: true; data: T } | { ok: false; error: string };

export type ActionCtx = { user: CurrentUser; db: TenantDb };

/** Every server action goes through here: session → role → Zod → handler. Rule violations become error codes. */
export async function runAction<S extends z.ZodType, T>(
  schema: S,
  action: Action | null,
  raw: unknown,
  fn: (input: z.infer<S>, ctx: ActionCtx) => Promise<T>,
): Promise<ActionResult<T>> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "unauthorized" };
  if (action && !can(user.role, action)) return { ok: false, error: "forbidden" };
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "invalid_input" };
  try {
    return { ok: true, data: await fn(parsed.data, { user, db: tenantDb(user.tenantId) }) };
  } catch (e) {
    if (e instanceof RuleError) return { ok: false, error: e.code };
    console.error(e);
    return { ok: false, error: "server_error" };
  }
}

export async function requireApi(action?: Action): Promise<CurrentUser | Response> {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });
  if (action && !can(user.role, action)) return Response.json({ error: "forbidden" }, { status: 403 });
  return user;
}
