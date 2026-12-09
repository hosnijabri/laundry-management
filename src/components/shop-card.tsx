"use client";

import { useTranslations } from "next-intl";
import { Clock, MapPin, MessageCircle, Phone } from "lucide-react";
import { whatsappLink } from "@/lib/rules";

export type ShopInfo = { name: string; phone: string; address: string; hours: string };

/** Call and WhatsApp buttons for the shop. `waText` is the message WhatsApp opens with. */
export function ShopContact({ shop, waText }: { shop: ShopInfo; waText: string }) {
  const t = useTranslations();
  if (!shop.phone) return null;
  return (
    <div className="grid grid-cols-2 gap-3">
      <a href={`tel:${shop.phone}`} className="lift flex min-h-12 items-center justify-center gap-2 rounded-2xl border bg-card font-semibold shadow-card">
        <Phone className="size-4" aria-hidden /> {t("track.call")}
      </a>
      <a
        href={whatsappLink(shop.phone, waText)}
        target="_blank"
        rel="noopener noreferrer"
        className="lift flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-[#1f8f4e] font-semibold text-white shadow-card"
      >
        <MessageCircle className="size-4" aria-hidden /> {t("portal.me.whatsapp")}
      </a>
    </div>
  );
}

/** The shop's name, hours, address (opens Maps) and contact buttons. */
export function ShopCard({ shop, waText }: { shop: ShopInfo; waText: string }) {
  const t = useTranslations();
  return (
    <section className="rise grid gap-3 rounded-3xl border border-border/70 bg-card p-5 text-sm shadow-card">
      <h2 className="font-bold">{t("portal.me.shop")}</h2>
      <p className="font-semibold">{shop.name}</p>
      {shop.hours ? (
        <p className="flex items-center gap-3">
          <Clock className="size-5 shrink-0 text-foam-ink" aria-hidden />
          <bdi dir="ltr">{shop.hours}</bdi>
        </p>
      ) : null}
      {shop.address ? (
        <a
          className="flex items-center gap-3 text-primary underline-offset-2 hover:underline"
          href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(shop.address)}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          <MapPin className="size-5 shrink-0 text-foam-ink" aria-hidden />
          <bdi>{shop.address}</bdi>
        </a>
      ) : null}
      <ShopContact shop={shop} waText={waText} />
    </section>
  );
}
