// Per-tenant WhatsApp templates and ticket texts (stored in Tenant.messages, editable in Settings).
// Placeholders: {name} {order} {count} {shop} {due} {total} {paid} {balance} {days} {hours} {phone}
export type L10n = { ar: string; fr: string; en: string };
export type ShopTexts = {
  templates: { ticket: L10n; ready: L10n; reminder: L10n; payment: L10n };
  policy: L10n;
  tracking: L10n;
};

export const DEFAULT_SHOP_TEXTS: ShopTexts = {
  templates: {
    ticket: {
      ar: "مرحباً {name}، تم تسجيل طلبك رقم {order} ({count} قطع) في {shop}. موعد الجاهزية: {due}. المجموع: {total} د.ت، المدفوع: {paid} د.ت، الباقي: {balance} د.ت.",
      fr: "Bonjour {name}, votre commande n° {order} ({count} pièces) est enregistrée chez {shop}. Prête le : {due}. Total : {total} DT, payé : {paid} DT, reste : {balance} DT.",
      en: "Hello {name}, your order #{order} ({count} items) is registered at {shop}. Ready on: {due}. Total: {total} TND, paid: {paid} TND, balance: {balance} TND.",
    },
    ready: {
      ar: "مرحباً {name}، طلبك رقم {order} جاهز ({count} قطع). ننتظرك في {shop}. أوقات العمل: {hours}.",
      fr: "Bonjour {name}, votre commande n° {order} est prête ({count} pièces). Nous vous attendons chez {shop}. Horaires : {hours}.",
      en: "Hello {name}, your order #{order} is ready ({count} items). See you at {shop}. Opening hours: {hours}.",
    },
    reminder: {
      ar: "مرحباً {name}، نذكّرك بأن طلبك رقم {order} جاهز منذ {days} أيام في {shop}. الباقي للدفع: {balance} د.ت. أوقات العمل: {hours}.",
      fr: "Bonjour {name}, petit rappel : votre commande n° {order} est prête depuis {days} jours chez {shop}. Reste à payer : {balance} DT. Horaires : {hours}.",
      en: "Hello {name}, a reminder that your order #{order} has been ready for {days} days at {shop}. Balance due: {balance} TND. Opening hours: {hours}.",
    },
    payment: {
      ar: "مرحباً {name}، نذكّرك بأن المبلغ المتبقي للطلب رقم {order} هو {balance} د.ت. شكراً لك. {shop}، أوقات العمل: {hours}.",
      fr: "Bonjour {name}, petit rappel : il reste {balance} DT à régler pour la commande n° {order}. Merci. {shop}, horaires : {hours}.",
      en: "Hello {name}, a reminder that {balance} TND is still due for order #{order}. Thank you. {shop}, opening hours: {hours}.",
    },
  },
  policy: {
    ar: "الطلبات غير المستلمة بعد 30 يوماً تخضع لشروط المحل.",
    fr: "Les articles non retirés après 30 jours sont soumis aux conditions du magasin.",
    en: "Items not collected within 30 days are subject to shop terms.",
  },
  tracking: {
    ar: "احتفظ بهذه التذكرة. للاستفسار اتصل بنا مع رقم الطلب.",
    fr: "Conservez ce ticket. Pour toute question, appelez-nous avec le n° de commande.",
    en: "Keep this ticket. Call us with your order number for any question.",
  },
};

/** Merge stored JSON over defaults so missing keys never break a ticket. */
export function shopTexts(stored: unknown): ShopTexts {
  const s = (stored ?? {}) as Partial<ShopTexts>;
  const d = DEFAULT_SHOP_TEXTS;
  const pick = (a: Partial<L10n> | undefined, b: L10n): L10n => ({
    ar: a?.ar || b.ar,
    fr: a?.fr || b.fr,
    en: a?.en || b.en,
  });
  return {
    templates: {
      ticket: pick(s.templates?.ticket, d.templates.ticket),
      ready: pick(s.templates?.ready, d.templates.ready),
      reminder: pick(s.templates?.reminder, d.templates.reminder),
      payment: pick(s.templates?.payment, d.templates.payment),
    },
    policy: pick(s.policy, d.policy),
    tracking: pick(s.tracking, d.tracking),
  };
}

export function localized(l: L10n, locale: string): string {
  return locale === "fr" ? l.fr : locale === "en" ? l.en : l.ar;
}
