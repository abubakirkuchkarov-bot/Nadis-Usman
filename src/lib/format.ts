import type { Locale } from "./i18n/config";

const currencyLabel: Record<Locale, string> = { ru: "сум", uz: "so‘m", en: "UZS" };

/** Formats whole UZS amounts: 450 000 сум */
export function formatMoney(amount: number, locale: Locale = "ru"): string {
  const n = Math.round(amount)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return `${n} ${currencyLabel[locale]}`;
}

/** Plain format used in Telegram messages: 450 000 UZS */
export function formatMoneyPlain(amount: number): string {
  return `${Math.round(amount).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ")} UZS`;
}

export function formatDate(d: Date | string, locale: Locale = "ru", withTime = false): string {
  const date = typeof d === "string" ? new Date(d) : d;
  const tag = locale === "uz" ? "uz-Latn-UZ" : locale === "en" ? "en-GB" : "ru-RU";
  return new Intl.DateTimeFormat(tag, {
    day: "2-digit",
    month: "short",
    year: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
    timeZone: "Asia/Tashkent",
  }).format(date);
}

export function discountPercent(price: number, compareAt?: number | null): number | null {
  if (!compareAt || compareAt <= price) return null;
  return Math.round(((compareAt - price) / compareAt) * 100);
}
