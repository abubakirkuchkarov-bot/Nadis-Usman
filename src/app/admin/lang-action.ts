"use server";

import { cookies } from "next/headers";
import { ADMIN_LANG_COOKIE, isAdminLang } from "@/lib/admin-i18n";

/** Remembers the admin interface language for this browser (one year). */
export async function setAdminLang(lang: string) {
  if (!isAdminLang(lang)) return;
  (await cookies()).set(ADMIN_LANG_COOKIE, lang, { path: "/", maxAge: 365 * 86400, sameSite: "lax", httpOnly: false, secure: process.env.NODE_ENV === "production" });
}
