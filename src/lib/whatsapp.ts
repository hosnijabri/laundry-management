import { fillTemplate, fromMillimes, toMillimes, whatsappLink } from "@/lib/rules";
import { fmtDate, firstName } from "@/lib/format";
import { localized, shopTexts } from "@/lib/shop-texts";

export type WaTemplate = "ticket" | "ready" | "reminder" | "payment";

type Dec = { toString(): string };

/** Click-to-chat link in the customer's language (spec §6 rule 12, §7.2–7.6). */
export function orderWhatsappLink(
  template: WaTemplate,
  order: { orderNumber: number; dueAt: Date; total: Dec; paid: Dec; readyAt: Date | null; itemCount: number },
  customer: { name: string; phone: string; locale: string },
  tenant: { name: string; phone: string; openingHours: string; messages: unknown },
  now = new Date(),
  /** Customer's tracking page; fills {link}, or is added on its own line when the shop's text has no {link}. */
  track?: string,
): string {
  const texts = shopTexts(tenant.messages);
  const locale = customer.locale;
  const balance = Math.max(0, toMillimes(order.total) - toMillimes(order.paid));
  const raw = localized(texts.templates[template], locale);
  const text = fillTemplate(raw, {
    name: firstName(customer.name),
    order: order.orderNumber,
    count: order.itemCount,
    shop: tenant.name,
    phone: tenant.phone,
    hours: tenant.openingHours,
    due: fmtDate(order.dueAt, locale),
    total: fromMillimes(toMillimes(order.total)),
    paid: fromMillimes(toMillimes(order.paid)),
    balance: fromMillimes(balance),
    days: order.readyAt ? Math.floor((now.getTime() - order.readyAt.getTime()) / 86_400_000) : 0,
    link: track ?? "",
  });
  return whatsappLink(customer.phone, track && !raw.includes("{link}") ? `${text}
${track}` : text);
}
