import Link from "next/link";
import type { ProductCardData } from "@/server/catalog";
import type { Dictionary } from "@/lib/i18n";
import type { Locale } from "@/lib/i18n/config";
import { formatMoney, discountPercent } from "@/lib/format";
import { ProductImage } from "./product-image";
import { WishlistButton } from "./wishlist-button";

export function ProductCard({ p, locale, dict, priority = false }: { p: ProductCardData; locale: Locale; dict: Dictionary; priority?: boolean }) {
  const off = discountPercent(p.price, p.compareAtPrice);
  return (
    <article className="group relative">
      <Link href={`/${locale}/p/${p.slug}`} className="block" aria-label={p.name}>
        <div className="relative aspect-[3/4] overflow-hidden bg-milk">
          <ProductImage
            image={p.image}
            sizes="(min-width:1280px) 25vw, (min-width:768px) 33vw, 50vw"
            priority={priority}
            fallbackLabel={p.name}
            className="absolute inset-0 size-full transition duration-700 ease-[var(--ease-soft)] group-hover:scale-[1.03]"
          />
          {p.hoverImage && (
            <ProductImage image={p.hoverImage} sizes="(min-width:1280px) 25vw, (min-width:768px) 33vw, 50vw" className="absolute inset-0 size-full opacity-0 transition duration-500 group-hover:opacity-100" />
          )}
          <div className="absolute left-2 top-2 flex flex-col gap-1">
            {!p.inStock && <span className="badge bg-ivory text-muted">{dict.common.outOfStock}</span>}
            {p.isNew && p.inStock && <span className="badge bg-ivory text-ink">{dict.common.new}</span>}
            {off && <span className="badge bg-sale text-white">−{off}%</span>}
          </div>
        </div>
        <div className="mt-3 space-y-1 pr-2">
          <p className="eyebrow">{p.categoryName}</p>
          <h3 className="line-clamp-2 text-[14px] leading-snug sm:text-[15px]">{p.name}</h3>
          <p className="flex flex-wrap items-baseline gap-2 text-[14px]">
            <span className={off ? "text-sale" : ""}>{formatMoney(p.price, locale)}</span>
            {p.compareAtPrice && <s className="text-[12px] text-muted">{formatMoney(p.compareAtPrice, locale)}</s>}
          </p>
          {p.colors.length > 1 && (
            <div className="flex gap-1.5 pt-1" aria-label={dict.common.color}>
              {p.colors.slice(0, 5).map((c) => (
                <span key={c.code} title={c.name} className="size-3 rounded-full border border-line" style={{ background: c.hex }} />
              ))}
            </div>
          )}
        </div>
      </Link>
      <WishlistButton productId={p.id} name={p.name} price={p.price} className="absolute right-2 top-2" />
    </article>
  );
}

export function ProductGrid({ items, locale, dict, priorityCount = 0 }: { items: ProductCardData[]; locale: Locale; dict: Dictionary; priorityCount?: number }) {
  return (
    <div className="grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-5 md:grid-cols-3 xl:grid-cols-4">
      {items.map((p, i) => (
        <ProductCard key={p.id} p={p} locale={locale} dict={dict} priority={i < priorityCount} />
      ))}
    </div>
  );
}
