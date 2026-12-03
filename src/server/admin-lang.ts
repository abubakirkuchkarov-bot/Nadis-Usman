import "server-only";
import { cookies } from "next/headers";
import { ADMIN_LANG_COOKIE, isAdminLang, makeT, type AdminLang, type T } from "@/lib/admin-i18n";

export async function getAdminLang(): Promise<AdminLang> {
  const v = (await cookies()).get(ADMIN_LANG_COOKIE)?.value;
  return isAdminLang(v) ? v : "ru";
}

export async function getAdminT(): Promise<T> {
  return makeT(await getAdminLang());
}

/** Page <title> in the signed-in person's admin language: `export const generateMetadata = adminTitle("Заказы")`. */
export function adminTitle(key: string) {
  return async () => ({ title: (await getAdminT())(key) });
}
