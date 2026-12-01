"use client";

import Link from "next/link";
import { useState } from "react";
import { apiFetch, useStore } from "./store-provider";
import { Quantity } from "./quantity";
import { formatMoney } from "@/lib/format";
import { errorText, fmt } from "@/lib/i18n";
import type { CartView } from "@/server/cart";

export function CartLines({ compact = false }: { compact?: boolean }) {
  const { cart, setCart, locale, dict, toast } = useStore();
  const [busy, setBusy] = useState<string | null>(null);
  if (!cart) return null;

  async function update(variantId: string, quantity: number) {
    setBusy(variantId);
    const r =
      quantity <= 0
        ? await apiFetch<CartView>(`/api/cart?locale=${locale}&variantId=${encodeURIComponent(variantId)}`, { method: "DELETE" })
        : await apiFetch<CartView>(`/api/cart?locale=${locale}`, { method: "PATCH", body: JSON.stringify({ variantId, quantity }) });
    setBusy(null);
    if (r.ok) setCart(r.data);
    else toast(errorText(dict, r.data.error), "error");
  }

  return (
    <ul className="divide-y divide-line">
      {cart.lines.map((l) => (
        <li key={l.variantId} className={`flex gap-4 py-5 ${busy === l.variantId ? "opacity-60" : ""}`}>
          <Link href={`/${locale}/p/${l.slug}`} className="block w-20 shrink-0 sm:w-24">
            <div className="aspect-[3/4] bg-milk">
              {l.image && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={l.image} alt={l.name} className="size-full object-cover" loading="lazy" />
              )}
            </div>
          </Link>
          <div className="flex min-w-0 flex-1 flex-col">
            <div className="flex justify-between gap-3">
              <Link href={`/${locale}/p/${l.slug}`} className="text-[14px] leading-snug hover:underline">{l.name}</Link>
              <span className="shrink-0 text-[14px]">{formatMoney(l.unitPrice * l.quantity, locale)}</span>
            </div>
            <dl className="mt-1 space-y-0.5 text-[12px] text-muted">
              <div className="flex gap-1"><dt>{dict.common.color}:</dt><dd className="flex items-center gap-1"><span className="inline-block size-2.5 rounded-full border border-line" style={{ background: l.colorHex }} />{l.color}</dd></div>
              <div className="flex gap-1"><dt>{dict.common.size}:</dt><dd>{l.size}</dd></div>
              {!compact && <div className="flex gap-1"><dt>{dict.common.sku}:</dt><dd>{l.variantSku}</dd></div>}
              {!compact && <div className="flex gap-1"><dt>{dict.common.price}:</dt><dd>{formatMoney(l.unitPrice, locale)}</dd></div>}
            </dl>
            {!l.available ? (
              <p className="mt-2 text-[13px] text-sale">{dict.cart.unavailable}</p>
            ) : (
              l.stock <= 3 && <p className="mt-1 text-[12px] text-warn">{fmt(dict.common.onlyLeft, { n: l.stock })}</p>
            )}
            <div className="mt-auto flex items-center justify-between pt-3">
              {l.available ? (
                <Quantity value={l.quantity} max={Math.min(l.stock, 10)} onChange={(n) => update(l.variantId, n)} label={dict.common.quantity} disabled={busy === l.variantId} />
              ) : (
                <span />
              )}
              <button type="button" onClick={() => update(l.variantId, 0)} className="text-[12px] uppercase tracking-[0.12em] text-muted underline-offset-4 hover:text-ink hover:underline">
                {dict.common.remove}
              </button>
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function PromoForm() {
  const { cart, setCart, locale, dict, toast } = useStore();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!cart) return null;

  async function apply(value: string | null) {
    setBusy(true);
    setError(null);
    const r = await apiFetch<CartView>("/api/cart/promo", { method: "POST", body: JSON.stringify({ code: value, locale }) });
    setBusy(false);
    setCart(r.data as CartView);
    if (!r.ok) setError(errorText(dict, r.data.error));
    else if (value) {
      toast(dict.cart.promoApplied);
      setCode("");
    }
  }

  if (cart.promoCode) {
    return (
      <div className="flex items-center justify-between border border-dashed border-sand-dark px-4 py-3 text-sm">
        <span>
          {dict.cart.promo}: <b className="tracking-wider">{cart.promoCode}</b>
          {cart.promoError && <span className="block text-[12px] text-sale">{errorText(dict, cart.promoError)}</span>}
        </span>
        <button type="button" className="text-[12px] uppercase tracking-[0.12em] underline" onClick={() => apply(null)} disabled={busy}>
          {dict.cart.promoRemove}
        </button>
      </div>
    );
  }
  return (
    // Not a <form>: this block is also rendered inside the checkout form (nested forms are invalid HTML).
    <div>
      <label className="label" htmlFor="promo">{dict.cart.promo}</label>
      <div className="flex">
        <input
          id="promo"
          className="field uppercase"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              if (code.trim()) void apply(code.trim());
            }
          }}
          maxLength={40}
          autoComplete="off"
          aria-invalid={Boolean(error)}
        />
        <button type="button" className="btn-outline shrink-0 border-l-0" disabled={busy || !code.trim()} onClick={() => code.trim() && apply(code.trim())}>
          {dict.cart.promoApply}
        </button>
      </div>
      {error && <p className="field-error" role="alert">{error}</p>}
    </div>
  );
}

export function CartTotals({ shipping }: { shipping?: number | null }) {
  const { cart, locale, dict } = useStore();
  if (!cart) return null;
  const total = cart.subtotal - cart.discount + (shipping ?? 0);
  return (
    <dl className="space-y-2 text-[14px]">
      <div className="flex justify-between"><dt>{dict.common.subtotal}</dt><dd>{formatMoney(cart.subtotal, locale)}</dd></div>
      {cart.discount > 0 && <div className="flex justify-between text-sale"><dt>{dict.common.discount}</dt><dd>−{formatMoney(cart.discount, locale)}</dd></div>}
      <div className="flex justify-between text-muted">
        <dt>{dict.common.shipping}</dt>
        <dd>{shipping == null ? dict.cart.shippingAtCheckout : shipping === 0 ? dict.common.free : formatMoney(shipping, locale)}</dd>
      </div>
      <div className="flex justify-between border-t border-line pt-3 text-base font-medium"><dt>{dict.common.total}</dt><dd>{formatMoney(total, locale)}</dd></div>
    </dl>
  );
}
