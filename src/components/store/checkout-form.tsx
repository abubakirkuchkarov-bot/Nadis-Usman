"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { apiFetch, useStore } from "./store-provider";
import { CartTotals, PromoForm } from "./cart-ui";
import { formatMoney } from "@/lib/format";
import { errorText, fmt } from "@/lib/i18n";
import { maxRedeemableBonus } from "@/lib/pricing";
import { track } from "@/lib/analytics";

export type CheckoutCountry = { code: string; name: string; phoneCode: string; requiresPostalCode: boolean; regions: { value: string; label: string }[] };
type Customer = {
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
  bonusBalance: number;
  address: Record<string, string> | null;
} | null;

type Form = Record<"firstName" | "lastName" | "phone" | "email" | "country" | "region" | "city" | "district" | "street" | "house" | "apartment" | "postalCode" | "landmark" | "comment", string>;

export function CheckoutForm({ countries, customer, maxRedeemPercent }: { countries: CheckoutCountry[]; customer: Customer; maxRedeemPercent: number }) {
  const { cart, dict, locale, refreshCart, signedIn } = useStore();
  const first = countries.find((c) => c.code === customer?.address?.country) ?? countries.find((c) => c.code === "UZ") ?? countries[0];
  const [f, setF] = useState<Form>({
    firstName: customer?.firstName ?? "",
    lastName: customer?.lastName ?? "",
    phone: customer?.phone || (first?.phoneCode ? `+${first.phoneCode.replace("+", "")} ` : ""),
    email: customer?.email ?? "",
    country: first?.code ?? "",
    region: customer?.address?.region ?? "",
    city: customer?.address?.city ?? "",
    district: customer?.address?.district ?? "",
    street: customer?.address?.street ?? "",
    house: customer?.address?.house ?? "",
    apartment: customer?.address?.apartment ?? "",
    postalCode: customer?.address?.postalCode ?? "",
    landmark: customer?.address?.landmark ?? "",
    comment: "",
  });
  const [consent, setConsent] = useState(false);
  const [useBonus, setUseBonus] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [fetchedQuote, setQuote] = useState<{ available: boolean; cost?: number; etaMinDays?: number; etaMaxDays?: number } | null>(null);

  const country = countries.find((c) => c.code === f.country);
  const goods = cart ? cart.subtotal - cart.discount : 0;
  const quoteNeeded = Boolean(f.country && !(country?.regions.length && !f.region));
  const quote = quoteNeeded ? fetchedQuote : null;

  useEffect(() => {
    if (cart && cart.lines.length) track("InitiateCheckout", { items: cart.lines.map((l) => ({ id: l.variantSku, name: l.name, price: l.unitPrice, quantity: l.quantity })) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [Boolean(cart)]);

  useEffect(() => {
    if (!quoteNeeded) return;
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      fetch(`/api/shipping?country=${f.country}&region=${encodeURIComponent(f.region || "-")}&amount=${goods}`, { signal: ctrl.signal })
        .then((r) => r.json())
        .then(setQuote)
        .catch(() => {});
    }, 250);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [f.country, f.region, goods, quoteNeeded]);

  const bonus = useMemo(() => (useBonus && customer ? maxRedeemableBonus(customer.bonusBalance, goods, maxRedeemPercent) : 0), [useBonus, customer, goods, maxRedeemPercent]);

  if (!cart) return <div className="container-x py-24 text-center text-muted">{dict.common.loading}</div>;
  if (!cart.lines.length)
    return (
      <div className="container-x flex flex-col items-center gap-6 py-28 text-center">
        <h1 className="font-display text-4xl font-light">{dict.checkout.title}</h1>
        <p className="text-muted">{dict.cart.empty}</p>
        <Link href={`/${locale}/new`} className="btn-primary">{dict.cart.emptyCta}</Link>
      </div>
    );
  if (!countries.length) return <div className="container-x py-24 text-center">{dict.checkout.noCountries}</div>;

  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    setF((s) => ({ ...s, [k]: e.target.value, ...(k === "country" ? { region: "" } : {}) }));
    setErrors((er) => ({ ...er, [k]: "" }));
  };

  const field = (k: keyof Form, label: string, opts: { required?: boolean; type?: string; autoComplete?: string; hint?: string; className?: string; inputMode?: "tel" | "email" | "numeric" } = {}) => (
    <div className={opts.className}>
      <label className="label" htmlFor={`f-${k}`}>
        {label} {!opts.required && <span className="normal-case tracking-normal text-muted">({dict.checkout.optional})</span>}
      </label>
      <input
        id={`f-${k}`}
        name={k}
        className="field"
        type={opts.type ?? "text"}
        value={f[k]}
        onChange={set(k)}
        required={opts.required}
        autoComplete={opts.autoComplete}
        inputMode={opts.inputMode}
        aria-invalid={Boolean(errors[k])}
        aria-describedby={errors[k] ? `e-${k}` : undefined}
        maxLength={k === "comment" ? 1000 : 160}
      />
      {opts.hint && !errors[k] && <p className="mt-1 text-[12px] text-muted">{opts.hint}</p>}
      {errors[k] && <p id={`e-${k}`} className="field-error">{errorText(dict, errors[k])}</p>}
    </div>
  );

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    const req: Record<string, string> = {};
    for (const k of ["firstName", "lastName", "phone", "country", "region", "city", "street", "house"] as const) if (!f[k].trim()) req[k] = "REQUIRED";
    if (country?.requiresPostalCode && !f.postalCode.trim()) req.postalCode = "REQUIRED";
    if (Object.keys(req).length) {
      setErrors(req);
      document.getElementById(`f-${Object.keys(req)[0]}`)?.focus();
      return;
    }
    setBusy(true);
    const r = await apiFetch<{ number: string; token: string; total: number }>("/api/checkout", {
      method: "POST",
      body: JSON.stringify({ ...f, locale, marketingConsent: consent, bonusToUse: bonus || undefined }),
    });
    if (!r.ok) {
      setBusy(false);
      if (r.data.fields) {
        setErrors(r.data.fields);
        document.getElementById(`f-${Object.keys(r.data.fields)[0]}`)?.focus();
      }
      setFormError(errorText(dict, r.data.error));
      if (["OUT_OF_STOCK", "VARIANT_UNAVAILABLE", "CART_EMPTY"].includes(r.data.error ?? "")) await refreshCart();
      return;
    }
    // Full navigation: avoids flashing the (now empty) cart and reloads header state.
    // Full navigation on purpose: a client transition re-rendered the now-empty checkout before leaving it.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign(`/${locale}/order/${r.data.token}?placed=1`);
  }

  const shippingCost = quote?.available ? (quote.cost ?? 0) : null;
  return (
    <form onSubmit={submit} noValidate className="container-x grid gap-10 py-10 lg:grid-cols-[1.5fr_1fr] lg:gap-16 lg:py-14">
      <div className="space-y-10">
        <h1 className="font-display text-4xl font-light">{dict.checkout.title}</h1>
        {!signedIn && (
          <p className="bg-milk px-4 py-3 text-sm">
            {dict.checkout.guestNote} <Link className="link-underline font-medium" href={`/${locale}/account/login?next=/${locale}/checkout`}>{dict.checkout.login}</Link>
          </p>
        )}
        <fieldset className="space-y-4">
          <legend className="mb-4 text-[13px] font-semibold uppercase tracking-[0.14em]">{dict.checkout.contact}</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            {field("firstName", dict.checkout.firstName, { required: true, autoComplete: "given-name" })}
            {field("lastName", dict.checkout.lastName, { required: true, autoComplete: "family-name" })}
            {field("phone", dict.checkout.phone, { required: true, type: "tel", autoComplete: "tel", inputMode: "tel", hint: dict.checkout.phoneHint })}
            {field("email", dict.checkout.email.replace(/ \(.*\)/, ""), { type: "email", autoComplete: "email", inputMode: "email" })}
          </div>
        </fieldset>

        <fieldset className="space-y-4">
          <legend className="mb-4 text-[13px] font-semibold uppercase tracking-[0.14em]">{dict.checkout.address}</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="f-country">{dict.checkout.country}</label>
              <select id="f-country" className="field" value={f.country} onChange={set("country")} autoComplete="country">
                {countries.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
              </select>
            </div>
            {country && country.regions.length > 0 ? (
              <div>
                <label className="label" htmlFor="f-region">{dict.checkout.region}</label>
                <select id="f-region" className="field" value={f.region} onChange={set("region")} aria-invalid={Boolean(errors.region)}>
                  <option value="">{dict.checkout.selectRegion}</option>
                  {country.regions.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                </select>
                {errors.region && <p className="field-error">{errorText(dict, errors.region)}</p>}
              </div>
            ) : (
              field("region", dict.checkout.region, { required: true, autoComplete: "address-level1" })
            )}
            {field("city", dict.checkout.city, { required: true, autoComplete: "address-level2" })}
            {field("district", dict.checkout.district, { autoComplete: "address-level3" })}
            {field("street", dict.checkout.street, { required: true, autoComplete: "address-line1", className: "sm:col-span-2" })}
            {field("house", dict.checkout.house, { required: true })}
            {field("apartment", dict.checkout.apartment, { autoComplete: "address-line2" })}
            {field("postalCode", dict.checkout.postalCode, { required: country?.requiresPostalCode, autoComplete: "postal-code", inputMode: "numeric" })}
            {field("landmark", dict.checkout.landmark)}
          </div>
          <div>
            <label className="label" htmlFor="f-comment">{dict.checkout.comment} <span className="normal-case tracking-normal text-muted">({dict.checkout.optional})</span></label>
            <textarea id="f-comment" className="field min-h-24" value={f.comment} onChange={set("comment")} maxLength={1000} />
          </div>
          {quote && !quote.available && <p className="text-sm text-sale" role="alert">{dict.errors.SHIPPING_UNAVAILABLE}</p>}
          {quote?.available && quote.etaMinDays != null && <p className="text-sm text-muted">{fmt(dict.checkout.eta, { min: quote.etaMinDays, max: quote.etaMaxDays ?? quote.etaMinDays })}</p>}
        </fieldset>

        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" className="mt-1 size-4 accent-ink" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          {dict.checkout.consent}
        </label>
      </div>

      <aside className="space-y-5 lg:sticky lg:top-24 lg:self-start">
        <div className="card space-y-5 p-6">
          <h2 className="text-[13px] font-semibold uppercase tracking-[0.14em]">{dict.checkout.summary}</h2>
          <ul className="max-h-[320px] space-y-4 overflow-y-auto">
            {cart.lines.filter((l) => l.available).map((l) => (
              <li key={l.variantId} className="flex gap-3 text-[13px]">
                <div className="relative w-14 shrink-0">
                  <div className="aspect-[3/4] bg-milk">
                    {l.image && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={l.image} alt="" className="size-full object-cover" />
                    )}
                  </div>
                  <span className="absolute -right-1.5 -top-1.5 grid size-5 place-items-center rounded-full bg-ink text-[10px] text-ivory">{l.quantity}</span>
                </div>
                <div className="flex-1">
                  <p>{l.name}</p>
                  <p className="text-muted">{l.color} / {l.size} · {l.variantSku}</p>
                </div>
                <p className="shrink-0">{formatMoney(l.lineTotal, locale)}</p>
              </li>
            ))}
          </ul>
          <PromoForm />
          {customer && customer.bonusBalance > 0 && (
            <label className="flex items-center justify-between gap-3 border border-line px-4 py-3 text-sm">
              <span className="flex items-center gap-3">
                <input type="checkbox" className="size-4 accent-ink" checked={useBonus} onChange={(e) => setUseBonus(e.target.checked)} />
                {dict.checkout.useBonus}
              </span>
              <span className="text-muted">{fmt(dict.checkout.bonusAvailable, { n: formatMoney(customer.bonusBalance, locale) })}</span>
            </label>
          )}
          <CartTotals shipping={shippingCost} />
          {bonus > 0 && (
            <p className="flex justify-between text-sm">
              <span>{dict.common.bonus}</span>
              <span>−{formatMoney(bonus, locale)}</span>
            </p>
          )}
          {bonus > 0 && <p className="flex justify-between border-t border-line pt-3 font-medium"><span>{dict.common.total}</span><span>{formatMoney(goods - bonus + (shippingCost ?? 0), locale)}</span></p>}
          {formError && <p className="bg-sale/10 px-4 py-3 text-sm text-sale" role="alert">{formError}</p>}
          <button className="btn-primary w-full" disabled={busy || quote?.available === false} data-testid="place-order">
            {busy ? dict.checkout.placing : dict.checkout.placeOrder}
          </button>
          <p className="text-[12px] leading-relaxed text-muted">{dict.checkout.paymentNote}</p>
          <p className="text-[11px] leading-relaxed text-muted">{dict.checkout.agree}</p>
        </div>
      </aside>
    </form>
  );
}
