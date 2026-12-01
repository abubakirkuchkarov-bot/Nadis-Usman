"use client";

import Link from "next/link";
import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { useStore } from "./store-provider";
import { CartLines, CartTotals } from "./cart-ui";
import { IconClose } from "../ui/icons";

export function MiniCart() {
  const { cart, cartOpen, setCartOpen, dict, locale } = useStore();
  const pathname = usePathname();
  useEffect(() => setCartOpen(false), [pathname, setCartOpen]);
  useEffect(() => {
    if (!cartOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setCartOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [cartOpen, setCartOpen]);
  if (!cartOpen) return null;
  const empty = !cart || cart.lines.length === 0;
  return (
    <div className="fixed inset-0 z-[60]" role="dialog" aria-modal="true" aria-label={dict.cart.title}>
      <div className="absolute inset-0 animate-fade-in bg-ink/40" onClick={() => setCartOpen(false)} />
      <aside className="absolute inset-y-0 right-0 flex w-full max-w-md animate-slide-in flex-col bg-ivory">
        <div className="flex h-16 items-center justify-between border-b border-line px-5">
          <h2 className="font-display text-2xl">{dict.cart.title}{cart && cart.count > 0 ? ` (${cart.count})` : ""}</h2>
          <button className="grid size-10 place-items-center" onClick={() => setCartOpen(false)} aria-label={dict.nav.close}>
            <IconClose />
          </button>
        </div>
        {empty ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-6 p-8 text-center">
            <p className="text-muted">{dict.cart.empty}</p>
            <Link href={`/${locale}/new`} className="btn-primary" onClick={() => setCartOpen(false)}>{dict.cart.emptyCta}</Link>
          </div>
        ) : (
          <>
            <div className="flex-1 overflow-y-auto px-5"><CartLines compact /></div>
            <div className="space-y-4 border-t border-line p-5">
              <CartTotals />
              <Link href={`/${locale}/checkout`} className="btn-primary w-full">{dict.cart.checkout}</Link>
              <Link href={`/${locale}/cart`} className="btn-outline w-full">{dict.cart.title}</Link>
            </div>
          </>
        )}
      </aside>
    </div>
  );
}
