import "server-only";
import { headers } from "next/headers";

/**
 * Absolute base URL for links that leave the app (tracking QR, WhatsApp). PUBLIC_URL wins (set it once the shop
 * has a real domain); otherwise the address this request came in on, which works on the shop's own network.
 */
export async function publicBase(): Promise<string> {
  const env = process.env.PUBLIC_URL?.replace(/\/+$/, "");
  if (env) return env;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

export async function trackUrl(token: string) {
  return `${await publicBase()}/t/${token}`;
}
