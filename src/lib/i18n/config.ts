export const locales = ["ru", "uz", "en"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "ru";

export const localeNames: Record<Locale, string> = { ru: "Русский", uz: "O‘zbekcha", en: "English" };
export const localeShort: Record<Locale, string> = { ru: "RU", uz: "UZ", en: "EN" };
export const htmlLang: Record<Locale, string> = { ru: "ru", uz: "uz", en: "en" };
export const ogLocale: Record<Locale, string> = { ru: "ru_RU", uz: "uz_UZ", en: "en_US" };

export function isLocale(v: unknown): v is Locale {
  return typeof v === "string" && (locales as readonly string[]).includes(v);
}

/** Picks the RU/UZ/EN column of a translatable record, falling back to RU. */
export function tr<T extends Record<string, unknown>>(row: T, field: string, locale: Locale): string {
  const suffix = locale === "ru" ? "Ru" : locale === "uz" ? "Uz" : "En";
  const v = row[`${field}${suffix}`];
  if (typeof v === "string" && v.trim()) return v;
  const fallback = row[`${field}Ru`];
  return typeof fallback === "string" ? fallback : "";
}

export function localeSuffix(locale: Locale): "Ru" | "Uz" | "En" {
  return locale === "ru" ? "Ru" : locale === "uz" ? "Uz" : "En";
}
