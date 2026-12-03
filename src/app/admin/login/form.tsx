"use client";

import { useActionState } from "react";
import { useT } from "@/components/admin/lang";
import { loginAction } from "./actions";

export function LoginForm() {
  const [state, action, pending] = useActionState(loginAction, undefined);
  const t = useT();
  return (
    <form action={action} className="space-y-5">
      <label className="block">
        <span className="a-label">E-mail</span>
        <input name="email" type="email" required autoComplete="username" className="a-input" />
      </label>
      <label className="block">
        <span className="a-label">{t("Пароль")}</span>
        <input name="password" type="password" required autoComplete="current-password" className="a-input" />
      </label>
      {state?.error && <p className="text-sm text-sale" role="alert">{t(state.error)}</p>}
      <button className="a-btn w-full" disabled={pending}>{pending ? "…" : t("Войти")}</button>
    </form>
  );
}
