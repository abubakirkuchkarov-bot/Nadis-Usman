"use client";

import Link from "next/link";
import { useStore } from "./store-provider";
import { CartLines, CartTotals, PromoForm } from "./cart-ui";

export function CartPageClient() {
  const { cart, dict, locale } = useStore();
  if (!cart) return <div className="container-x py-24 text-center text-muted">{dict.common.loading}</div>;
  if (!cart.lines.length)
    return (
      <div className="container-x flex flex-col items-center gap-6 py-28 text-center">
        <h1 className="font-display text-4xl font-light">{dict.cart.title}</h1>
        <p className="text-muted">{dict.cart.empty}</p>
        <Link href={`/${locale}/new`} className="btn-primary">{dict.cart.emptyCta}</Link>
      </div>
    );
  const hasUnavailable = cart.lines.some((l) => !l.available);
  return (
    <div className="container-x grid gap-10 py-10 lg:grid-cols-[1.6fr_1fr] lg:gap-16 lg:py-14">
      <section>
        <h1 className="font-display text-4xl font-light">{dict.cart.title} <span className="text-2xl text-muted">({cart.count})</span></h1>
        {cart.adjusted && <p className="mt-4 bg-milk px-4 py-3 text-sm" role="status">{dict.cart.stockChanged}</p>}
        <div className="mt-6 border-t border-line"><CartLines /></div>
      </section>
      <aside className="space-y-6 lg:sticky lg:top-24 lg:self-start">
        <div className="card space-y-6 p-6">
          <PromoForm />
          <CartTotals />
          <Link href={`/${locale}/checkout`} className={`btn-primary w-full ${hasUnavailable && cart.count === 0 ? "pointer-events-none opacity-50" : ""}`}>{dict.cart.checkout}</Link>
        </div>
        <p className="text-[13px] leading-relaxed text-muted">{dict.checkout.paymentNote}</p>
      </aside>
    </div>
  );
}
