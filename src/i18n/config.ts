export const LOCALES = ["ar", "fr", "en"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "ar";
export const LOCALE_COOKIE = "locale";

export function isLocale(v: unknown): v is Locale {
  return typeof v === "string" && (LOCALES as readonly string[]).includes(v);
}
export function dirOf(locale: string): "rtl" | "ltr" {
  return locale === "ar" ? "rtl" : "ltr";
}
/** Pick the localized name column (nameAr / nameFr / nameEn). */
export function nameOf(row: { nameAr: string; nameFr: string; nameEn: string }, locale: string): string {
  return locale === "fr" ? row.nameFr : locale === "en" ? row.nameEn : row.nameAr;
}
