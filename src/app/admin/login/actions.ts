"use server";

import { tk } from "@/lib/admin-i18n";
import { redirect } from "next/navigation";
import { staffLogin, staffLogout } from "@/server/auth/staff";
import { AppError } from "@/server/errors";

export async function loginAction(_: unknown, fd: FormData): Promise<{ error: string } | undefined> {
  try {
    await staffLogin(String(fd.get("email") ?? ""), String(fd.get("password") ?? ""));
  } catch (e) {
    if (e instanceof AppError && e.code === "RATE_LIMITED") return { error: tk("Слишком много попыток. Попробуйте через 15 минут.") };
    return { error: tk("Неверный e-mail или пароль.") };
  }
  redirect("/admin");
}

export async function logoutAction() {
  await staffLogout();
  redirect("/admin/login");
}
