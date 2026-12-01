import ru, { type Dictionary } from "./dictionaries/ru";
import uz from "./dictionaries/uz";
import en from "./dictionaries/en";
import type { Locale } from "./config";

export type { Dictionary };
const dictionaries: Record<Locale, Dictionary> = { ru, uz, en };

export function getDictionary(locale: Locale): Dictionary {
  return dictionaries[locale] ?? ru;
}

/** Replaces {name} placeholders. */
export function fmt(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ""));
}

export function errorText(dict: Dictionary, code: string | undefined): string {
  if (!code) return dict.errors.GENERIC;
  return (dict.errors as Record<string, string>)[code] ?? dict.errors.GENERIC;
}

export function colorName(packed: string, locale: Locale): string {
  // Order item colour snapshot is stored as "ru|uz|en".
  const parts = packed.split("|");
  return (locale === "uz" ? parts[1] : locale === "en" ? parts[2] : parts[0]) || parts[0];
}
