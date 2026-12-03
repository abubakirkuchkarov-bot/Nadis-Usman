import { UZ } from "./uz";

/**
 * Admin panel language (RU / UZ). The Russian phrase is the key: when a phrase has no
 * Uzbek translation the Russian text is shown, so nothing ever renders blank. A unit test
 * checks that every phrase used in the admin has a translation (tests/unit/admin-i18n.test.ts).
 */
export const ADMIN_LANGS = ["ru", "uz"] as const;
export type AdminLang = (typeof ADMIN_LANGS)[number];
export const ADMIN_LANG_COOKIE = "nds_admin_lang";

export function isAdminLang(v: unknown): v is AdminLang {
  return v === "ru" || v === "uz";
}

export type TVars = Record<string, string | number>;
export type T = (key: string, vars?: TVars) => string;

export function translate(lang: AdminLang, key: string, vars?: TVars): string {
  let s = lang === "uz" ? (UZ[key] ?? key) : key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
  return s;
}

export function makeT(lang: AdminLang): T {
  return (key, vars) => translate(lang, key, vars);
}

/** Marks a phrase for translation where it is stored in data (nav items, option lists) and translated later. */
export const tk = <S extends string>(s: S): S => s;
