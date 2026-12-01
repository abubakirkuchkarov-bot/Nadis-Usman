"use client";

import { useActionState } from "react";
import { loginAction } from "./actions";

export function LoginForm() {
  const [state, action, pending] = useActionState(loginAction, undefined);
  return (
    <form action={action} className="a-card space-y-4">
      <label className="block">
        <span className="a-label">E-mail</span>
        <input name="email" type="email" required autoComplete="username" className="a-input" />
      </label>
      <label className="block">
        <span className="a-label">Пароль</span>
        <input name="password" type="password" required autoComplete="current-password" className="a-input" />
      </label>
      {state?.error && <p className="text-sm text-sale" role="alert">{state.error}</p>}
      <button className="a-btn w-full" disabled={pending}>{pending ? "…" : "Войти"}</button>
    </form>
  );
}
