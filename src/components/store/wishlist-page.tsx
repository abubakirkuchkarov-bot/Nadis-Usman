"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { apiFetch, useStore } from "./store-provider";
import { WishlistButton } from "./wishlist-button";
import { formatMoney } from "@/lib/format";
import type { ProductCardData } from "@/server/catalog";

export function WishlistPageClient() {
  const { wishlist, dict, locale, signedIn } = useStore();
  const [loaded, setItems] = useState<ProductCardData[] | null>(null);
  const key = [...wishlist].join(",");
  const items = key ? loaded : [];
  useEffect(() => {
    if (!key) return;
    apiFetch<{ items: ProductCardData[] }>(`/api/products?locale=${locale}&ids=${encodeURIComponent(key)}`).then((r) => setItems(r.ok ? r.data.items : []));
  }, [key, locale]);

  return (
    <div className="container-x py-10 sm:py-14">
      <h1 className="font-display text-4xl font-light">{dict.wishlist.title}</h1>
      {!signedIn && wishlist.size > 0 && (
        <p className="mt-3 text-sm text-muted">
          {dict.wishlist.guestNote} <Link href={`/${locale}/account/login?next=/${locale}/wishlist`} className="link-underline text-ink">{dict.account.login}</Link>
        </p>
      )}
      {items === null ? (
        <p className="py-20 text-center text-muted">{dict.common.loading}</p>
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center gap-6 py-24 text-center">
          <p className="max-w-md text-muted">{dict.wishlist.empty}</p>
          <Link href={`/${locale}/new`} className="btn-primary">{dict.cart.emptyCta}</Link>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-5 md:grid-cols-3 xl:grid-cols-4">
          {items.map((p) => (
            <article key={p.id} className="relative">
              <Link href={`/${locale}/p/${p.slug}`} className="block">
                <div className="aspect-[3/4] overflow-hidden bg-milk">
                  {p.image && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={p.image.src} srcSet={p.image.srcSet} sizes="(min-width:768px) 25vw, 50vw" alt={p.name} loading="lazy" className="size-full object-cover" />
                  )}
                </div>
                <h2 className="mt-3 text-[14px]">{p.name}</h2>
                <p className="text-[14px]">{formatMoney(p.price, locale)}</p>
                {!p.inStock && <p className="text-[12px] text-muted">{dict.common.outOfStock}</p>}
              </Link>
              <WishlistButton productId={p.id} name={p.name} price={p.price} className="absolute right-2 top-2" />
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
