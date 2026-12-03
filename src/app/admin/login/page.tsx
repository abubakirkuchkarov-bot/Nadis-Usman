import { redirect } from "next/navigation";
import { getStaff } from "@/server/auth/staff";
import { getAdminLang } from "@/server/admin-lang";
import { makeT } from "@/lib/admin-i18n";
import { AdminLangProvider, LangSwitch } from "@/components/admin/lang";
import { LoginForm } from "./form";

export const metadata = { title: "Вход · Kirish" };

export default async function AdminLogin() {
  if (await getStaff()) redirect("/admin");
  const lang = await getAdminLang();
  const t = makeT(lang);
  return (
    <AdminLangProvider lang={lang}>
      <div className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
        <div className="relative hidden overflow-hidden bg-milk lg:block" aria-hidden>
          <div className="absolute inset-0 bg-[radial-gradient(120%_80%_at_20%_10%,#fbf9f5_0%,#efe5d8_55%,#d8c6ae_100%)]" />
          <div className="absolute bottom-12 left-12 right-12">
            <p className="text-[11px] uppercase tracking-[0.28em] text-taupe">NADISOSMAN · {new Date().getFullYear()}</p>
            <p className="mt-4 max-w-md font-display text-5xl font-light leading-[1.05] text-ink">{t("Сдержанная элегантность — и в управлении магазином.")}</p>
          </div>
        </div>
        <div className="flex flex-col p-6 sm:p-10">
          <div className="flex justify-end">
            <LangSwitch />
          </div>
          <div className="mx-auto my-auto w-full max-w-sm py-10">
            <p className="font-display text-[34px] leading-none tracking-[0.3em]">NADISOSMAN</p>
            <p className="mb-10 mt-3 text-[11px] uppercase tracking-[0.26em] text-muted">{t("Панель управления")}</p>
            <h1 className="font-display text-3xl font-light">{t("Вход для сотрудников")}</h1>
            <p className="mb-6 mt-2 text-sm text-muted">{t("Используйте рабочий e-mail и пароль, выданные владельцем.")}</p>
            <LoginForm />
          </div>
        </div>
      </div>
    </AdminLangProvider>
  );
}
