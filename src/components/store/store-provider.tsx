"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { Dictionary } from "@/lib/i18n";
import type { Locale } from "@/lib/i18n/config";
import type { CartView } from "@/server/cart";

type Toast = { id: number; text: string; tone?: "ok" | "error" };

type StoreCtx = {
  locale: Locale;
  dict: Dictionary;
  signedIn: boolean;
  cart: CartView | null;
  refreshCart: () => Promise<void>;
  setCart: (c: CartView) => void;
  cartOpen: boolean;
  setCartOpen: (v: boolean) => void;
  wishlist: Set<string>;
  toggleWishlist: (productId: string) => Promise<boolean>;
  toast: (text: string, tone?: Toast["tone"]) => void;
};

const Ctx = createContext<StoreCtx | null>(null);
const WL_KEY = "nds_wishlist";

export function useStore() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useStore outside StoreProvider");
  return v;
}

export async function apiFetch<T>(url: string, init?: RequestInit): Promise<{ ok: boolean; status: number; data: T & { error?: string; fields?: Record<string, string> } }> {
  const res = await fetch(url, { ...init, headers: { "content-type": "application/json", ...(init?.headers ?? {}) } });
  const data = await res.json().catch(() => ({ error: "GENERIC" }));
  return { ok: res.ok, status: res.status, data };
}

function readLocalWishlist(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(WL_KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function StoreProvider({ locale, dict, signedIn, children }: { locale: Locale; dict: Dictionary; signedIn: boolean; children: React.ReactNode }) {
  const [cart, setCart] = useState<CartView | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [wishlist, setWishlist] = useState<Set<string>>(new Set());
  const [toasts, setToasts] = useState<Toast[]>([]);
  const seq = useRef(0);

  const toast = useCallback((text: string, tone: Toast["tone"] = "ok") => {
    const id = ++seq.current;
    setToasts((t) => [...t, { id, text, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3200);
  }, []);

  const refreshCart = useCallback(async () => {
    const r = await apiFetch<CartView>(`/api/cart?locale=${locale}`);
    if (r.ok) setCart(r.data);
  }, [locale]);

  useEffect(() => {
    let alive = true;
    apiFetch<CartView>(`/api/cart?locale=${locale}`).then((r) => {
      if (alive && r.ok) setCart(r.data);
    });
    return () => {
      alive = false;
    };
  }, [locale]);

  // Wishlist: browser storage for guests, server for customers (guest items are transferred on sign-in).
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const local = readLocalWishlist();
      if (!signedIn) {
        if (!cancelled) setWishlist(new Set(local));
        return;
      }
      const r = local.length
        ? await apiFetch<{ ids: string[] }>("/api/wishlist/merge", { method: "POST", body: JSON.stringify({ ids: local }) })
        : await apiFetch<{ ids: string[] }>("/api/wishlist");
      if (r.ok) {
        localStorage.removeItem(WL_KEY);
        if (!cancelled) setWishlist(new Set(r.data.ids));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [signedIn]);

  const toggleWishlist = useCallback(
    async (productId: string) => {
      const has = wishlist.has(productId);
      const next = new Set(wishlist);
      if (has) next.delete(productId);
      else next.add(productId);
      setWishlist(next);
      if (signedIn) {
        const r = has
          ? await apiFetch(`/api/wishlist?productId=${encodeURIComponent(productId)}`, { method: "DELETE" })
          : await apiFetch("/api/wishlist", { method: "POST", body: JSON.stringify({ productId }) });
        if (!r.ok) {
          setWishlist(wishlist);
          toast(dict.common.error, "error");
          return has;
        }
      } else {
        localStorage.setItem(WL_KEY, JSON.stringify([...next]));
      }
      toast(has ? dict.product.removedFromWishlist : dict.product.addedToWishlist);
      return !has;
    },
    [wishlist, signedIn, toast, dict],
  );

  const value = useMemo(
    () => ({ locale, dict, signedIn, cart, refreshCart, setCart, cartOpen, setCartOpen, wishlist, toggleWishlist, toast }),
    [locale, dict, signedIn, cart, refreshCart, cartOpen, wishlist, toggleWishlist, toast],
  );

  return (
    <Ctx.Provider value={value}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-4 z-[80] flex flex-col items-center gap-2 px-4">
        {toasts.map((t) => (
          <div key={t.id} className={`animate-fade-up px-5 py-3 text-sm shadow-lg ${t.tone === "error" ? "bg-sale text-white" : "bg-ink text-ivory"}`}>
            {t.text}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}
