// Display helpers shared by server and client components.
import { formatMoney } from "@/lib/rules";

const INTL_LOCALE: Record<string, string> = { ar: "ar-TN", fr: "fr-TN", en: "en-GB" };
const TZ = "Africa/Tunis";

function intl(locale: string) {
  return INTL_LOCALE[locale] ?? "ar-TN";
}

export function fmtDateTime(d: Date | string, locale: string): string {
  return new Intl.DateTimeFormat(intl(locale), {
    timeZone: TZ,
    numberingSystem: "latn",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(d));
}

export function fmtDate(d: Date | string, locale: string): string {
  return new Intl.DateTimeFormat(intl(locale), {
    timeZone: TZ,
    numberingSystem: "latn",
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(new Date(d));
}

/** Full date with year, for documents that must stand alone (invoices): 15/11/2026. */
export function fmtDateFull(d: Date | string, locale: string): string {
  return new Intl.DateTimeFormat(intl(locale), {
    timeZone: TZ,
    numberingSystem: "latn",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(d));
}

export function fmtTime(d: Date | string, locale: string): string {
  return new Intl.DateTimeFormat(intl(locale), {
    timeZone: TZ,
    numberingSystem: "latn",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(d));
}

/** Value for <input type="datetime-local"> in shop time. */
export function toLocalInput(d: Date): string {
  return new Date(d.getTime() + 3600_000).toISOString().slice(0, 16);
}
export function fromLocalInput(v: string): Date {
  return new Date(new Date(`${v}:00Z`).getTime() - 3600_000);
}

export function money(v: string | number | { toString(): string }): string {
  return formatMoney(v);
}

export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name;
}

type Piece = { nameAr: string; nameFr: string; nameEn: string; share: number };

/** Localized name of an order item: the piece name for multi-piece types, else the garment type. */
export function itemName(
  item: { pieceName: string },
  gt: { nameAr: string; nameFr: string; nameEn: string; pieces: unknown },
  locale: string,
): string {
  const pieces = (Array.isArray(gt.pieces) ? gt.pieces : []) as Piece[];
  const p = pieces.find((x) => [x.nameAr, x.nameFr, x.nameEn].includes(item.pieceName));
  const row = p ?? gt;
  return locale === "fr" ? row.nameFr : locale === "en" ? row.nameEn : row.nameAr;
}
