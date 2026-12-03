"use client";

import { createContext, useContext, useMemo, useTransition } from "react";
import { useRouter } from "next/navigation";
import { makeT, type AdminLang, type T } from "@/lib/admin-i18n";
import { setAdminLang } from "@/app/admin/lang-action";

const Ctx = createContext<AdminLang>("ru");

export function AdminLangProvider({ lang, children }: { lang: AdminLang; children: React.ReactNode }) {
  return <Ctx.Provider value={lang}>{children}</Ctx.Provider>;
}

export function useAdminLang(): AdminLang {
  return useContext(Ctx);
}

export function useT(): T {
  const lang = useContext(Ctx);
  return useMemo(() => makeT(lang), [lang]);
}

/** RU | UZ switch. Stores the choice in a cookie and re-renders the current page. */
export function LangSwitch({ className = "" }: { className?: string }) {
  const lang = useAdminLang();
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <div className={`inline-flex border border-line text-[11px] font-medium tracking-[0.16em] ${pending ? "opacity-60" : ""} ${className}`} role="group" aria-label="Язык / Til">
      {(["ru", "uz"] as const).map((l) => (
        <button
          key={l}
          type="button"
          aria-pressed={lang === l}
          disabled={pending}
          onClick={() =>
            start(async () => {
              await setAdminLang(l);
              router.refresh();
            })
          }
          className={`h-8 px-3 uppercase transition ${lang === l ? "bg-ink text-ivory" : "text-ink-soft hover:bg-milk"}`}
          data-testid={`admin-lang-${l}`}
        >
          {l}
        </button>
      ))}
    </div>
  );
}
