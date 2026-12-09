"use server";

import { randomUUID } from "node:crypto";
import { cookies, headers } from "next/headers";
import { getLocale } from "next-intl/server";
import { prisma } from "@/lib/db";
import type { ActionResult } from "@/lib/session";
import { RuleError, normalizePhone } from "@/lib/rules";
import { mySpaceSchema, portalQuickSchema, publicPickupSchema } from "@/lib/schemas";
import { getDeviceTenant } from "@/lib/tenant";
import { overLimit } from "@/lib/rate-limit";
import { createPickup } from "@/lib/pickups";
import { SPACE_COOKIE } from "@/lib/portal";

const YEAR = 365 * 24 * 3600;
const MIN = 60_000;

async function clientIp() {
  return (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
}

async function rememberOnPhone(token: string) {
  (await cookies()).set(SPACE_COOKIE, token, { maxAge: YEAR, httpOnly: true, sameSite: "lax", path: "/" });
}

/** The customer's page secret, created the first time it is needed. */
async function spaceToken(customerId: string) {
  await prisma.customer.updateMany({ where: { id: customerId, portalToken: null }, data: { portalToken: randomUUID() } });
  return (await prisma.customer.findUniqueOrThrow({ where: { id: customerId }, select: { portalToken: true } })).portalToken!;
}

/** An existing customer opens their page with their phone and the number on any of their tickets. */
export async function openMySpace(raw: unknown): Promise<ActionResult<{ url: string }>> {
  const parsed = mySpaceSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "invalid_input" };
  const phone = normalizePhone(parsed.data.phone);
  if (!phone) return { ok: false, error: "invalid_phone" };
  // Ticket numbers are short: cap the guesses per phone and per connection.
  if (overLimit(`space:${phone}`, 8, 15 * MIN) || overLimit(`space-ip:${await clientIp()}`, 30, 15 * MIN))
    return { ok: false, error: "too_many_tries" };
  const tenant = await getDeviceTenant();
  if (!tenant) return { ok: false, error: "not_found" };
  const c = await prisma.customer.findFirst({
    where: { tenantId: tenant.id, phone, orders: { some: { orderNumber: Number(parsed.data.order) } } },
    select: { id: true },
  });
  if (!c) return { ok: false, error: "space_not_found" };
  const token = await spaceToken(c.id);
  await rememberOnPhone(token);
  return { ok: true, data: { url: `/c/${token}` } };
}

/**
 * Anyone asks the driver to come. A new phone becomes a new customer and lands on their own page; an existing
 * phone only gets the request (never their page, which would let anyone read a customer's orders by phone).
 */
export async function askPickupPublic(raw: unknown): Promise<ActionResult<{ url: string | null }>> {
  const parsed = publicPickupSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "invalid_input" };
  const input = parsed.data;
  const phone = normalizePhone(input.phone);
  if (!phone) return { ok: false, error: "invalid_phone" };
  if (overLimit(`pickup:${phone}`, 3, 60 * MIN) || overLimit(`pickup-ip:${await clientIp()}`, 10, 60 * MIN))
    return { ok: false, error: "too_many_tries" };
  const tenant = await getDeviceTenant();
  if (!tenant) return { ok: false, error: "not_found" };
  try {
    let c = await prisma.customer.findFirst({ where: { tenantId: tenant.id, phone }, select: { id: true, tenantId: true, address: true } });
    const isNew = !c;
    if (!c)
      c = await prisma.customer.create({
        data: { tenantId: tenant.id, phone, name: input.name, locale: await getLocale(), address: input.address },
        select: { id: true, tenantId: true, address: true },
      });
    await createPickup(c, { items: input.items, address: input.address, date: input.date, slot: input.slot, note: input.note });
    if (!isNew) return { ok: true, data: { url: null } };
    const token = await spaceToken(c.id);
    await rememberOnPhone(token);
    return { ok: true, data: { url: `/c/${token}` } };
  } catch (e) {
    if (e instanceof RuleError) return { ok: false, error: e.code };
    console.error(e);
    return { ok: false, error: "server_error" };
  }
}

/** Opening their page from the WhatsApp link also remembers it on this phone. */
export async function rememberSpace(raw: unknown): Promise<ActionResult<null>> {
  const parsed = portalQuickSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "invalid_input" };
  const c = await prisma.customer.findUnique({ where: { portalToken: parsed.data.token }, select: { id: true } });
  if (!c) return { ok: false, error: "not_found" };
  await rememberOnPhone(parsed.data.token);
  return { ok: true, data: null };
}

/** "Not me": the phone forgets the page (a shared or borrowed phone). */
export async function forgetSpace(): Promise<ActionResult<null>> {
  (await cookies()).delete(SPACE_COOKIE);
  return { ok: true, data: null };
}
