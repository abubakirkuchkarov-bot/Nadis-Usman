"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { apiFetch, useStore } from "./store-provider";
import { errorText } from "@/lib/i18n";

function safeNext(next: string | null, locale: string) {
  return next && next.startsWith(`/${locale}/`) && !next.startsWith("//") ? next : `/${locale}/account`;
}

export function LoginForm() {
  const { dict, locale } = useStore();
  const sp = useSearchParams();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        setBusy(true);
        setError(null);
        const r = await apiFetch("/api/account/login", { method: "POST", body: JSON.stringify({ login: fd.get("login"), password: fd.get("password") }) });
        setBusy(false);
        if (!r.ok) return setError(errorText(dict, r.data.error));
        // full reload so the server layout picks up the new session (cart + wishlist merge)
        window.location.href = safeNext(sp.get("next"), locale);
      }}
    >
      <div>
        <label className="label" htmlFor="login">{dict.account.loginField}</label>
        <input id="login" name="login" required className="field" autoComplete="username" />
      </div>
      <div>
        <label className="label" htmlFor="password">{dict.account.password}</label>
        <input id="password" name="password" type="password" required className="field" autoComplete="current-password" />
      </div>
      {error && <p className="field-error" role="alert">{error}</p>}
      <button className="btn-primary w-full" disabled={busy}>{dict.account.login}</button>
      <p className="text-center text-sm text-muted">
        {dict.account.noAccount} <Link className="link-underline text-ink" href={`/${locale}/account/register${sp.get("next") ? `?next=${encodeURIComponent(sp.get("next")!)}` : ""}`}>{dict.account.register}</Link>
      </p>
    </form>
  );
}

export function RegisterForm() {
  const { dict, locale } = useStore();
  const sp = useSearchParams();
  const router = useRouter();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const input = (name: string, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div>
      <label className="label" htmlFor={`r-${name}`}>{label}</label>
      <input id={`r-${name}`} name={name} className="field" aria-invalid={Boolean(errors[name])} {...props} />
      {errors[name] && <p className="field-error">{errorText(dict, errors[name])}</p>}
    </div>
  );
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        setBusy(true);
        setError(null);
        setErrors({});
        const r = await apiFetch("/api/account/register", {
          method: "POST",
          body: JSON.stringify({
            firstName: fd.get("firstName"),
            lastName: fd.get("lastName"),
            phone: fd.get("phone"),
            email: fd.get("email"),
            password: fd.get("password"),
            marketingConsent: fd.get("consent") === "on",
            locale,
          }),
        });
        setBusy(false);
        if (!r.ok) {
          if (r.data.fields) setErrors(r.data.fields);
          return setError(errorText(dict, r.data.error));
        }
        router.refresh();
        window.location.href = safeNext(sp.get("next"), locale);
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {input("firstName", dict.checkout.firstName, { required: true, autoComplete: "given-name" })}
        {input("lastName", dict.checkout.lastName, { autoComplete: "family-name" })}
      </div>
      {input("phone", dict.checkout.phone, { required: true, type: "tel", autoComplete: "tel", placeholder: "+998 90 123 45 67" })}
      {input("email", dict.checkout.email, { type: "email", autoComplete: "email" })}
      {input("password", dict.account.password, { required: true, type: "password", autoComplete: "new-password", minLength: 10 })}
      <p className="-mt-2 text-[12px] text-muted">{dict.account.passwordHint}</p>
      <label className="flex items-start gap-3 text-sm"><input type="checkbox" name="consent" className="mt-1 size-4 accent-ink" />{dict.account.consent}</label>
      {error && <p className="field-error" role="alert">{error}</p>}
      <button className="btn-primary w-full" disabled={busy}>{dict.account.register}</button>
      <p className="text-center text-sm text-muted">
        {dict.account.haveAccount} <Link className="link-underline text-ink" href={`/${locale}/account/login`}>{dict.account.login}</Link>
      </p>
    </form>
  );
}

export function LogoutButton() {
  const { dict, locale } = useStore();
  return (
    <button
      type="button"
      className="btn-outline"
      onClick={async () => {
        await apiFetch("/api/account/logout", { method: "POST" });
        // Full reload on purpose: the header, cart and wishlist must re-render with the new session cookie.
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.href = `/${locale}`;
      }}
    >
      {dict.account.logout}
    </button>
  );
}
