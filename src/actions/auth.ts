"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AuthError } from "next-auth";
import { z } from "zod";
import { signIn, signOut } from "@/auth";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/session";
import { LOCALE_COOKIE, isLocale } from "@/i18n/config";
import { TENANT_COOKIE } from "@/lib/tenant";

const YEAR = 365 * 24 * 3600;


type LoginState = { error?: string } | undefined;

async function remember(tenantSlug: string, locale: string) {
  const c = await cookies();
  c.set(TENANT_COOKIE, tenantSlug, { maxAge: YEAR, httpOnly: true, sameSite: "lax", path: "/" });
  if (isLocale(locale)) c.set(LOCALE_COOKIE, locale, { maxAge: YEAR, sameSite: "lax", path: "/" });
}

function authErrorCode(e: AuthError): string {
  return (e as AuthError & { code?: string }).code === "locked" ? "locked" : "bad_credentials";
}

export async function loginWithPassword(_prev: LoginState, form: FormData): Promise<LoginState> {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  try {
    await signIn("password", { email, password, redirect: false });
  } catch (e) {
    if (e instanceof AuthError) return { error: authErrorCode(e) };
    throw e;
  }
  const u = await prisma.user.findFirst({ where: { email, active: true }, include: { tenant: true } });
  if (u) await remember(u.tenant.slug, u.locale);
  redirect("/");
}

const pinInput = z.object({ userId: z.uuid(), pin: z.string().regex(/^\d{4}$/) });

export async function loginWithPin(input: { userId: string; pin: string }): Promise<LoginState> {
  const parsed = pinInput.safeParse(input);
  if (!parsed.success) return { error: "bad_credentials" };
  try {
    await signIn("pin", { ...parsed.data, redirect: false });
  } catch (e) {
    if (e instanceof AuthError) return { error: authErrorCode(e) };
    throw e;
  }
  const u = await prisma.user.findUnique({ where: { id: parsed.data.userId }, include: { tenant: true } });
  if (u) await remember(u.tenant.slug, u.locale);
  redirect("/");
}

export async function logout(reason?: "locked" | "switch") {
  await signOut({ redirect: false });
  redirect(reason === "locked" ? "/login?locked=1" : "/login");
}

export async function setLocale(locale: string) {
  if (!isLocale(locale)) return;
  (await cookies()).set(LOCALE_COOKIE, locale, { maxAge: YEAR, sameSite: "lax", path: "/" });
  const user = await getCurrentUser();
  if (user) await prisma.user.update({ where: { id: user.id }, data: { locale } });
}
