import Link from "next/link";
import type { ProductCardData } from "@/server/catalog";
import type { Dictionary } from "@/lib/i18n";
import type { Locale } from "@/lib/i18n/config";
import { ProductCard } from "./product-card";
import { IconArrow } from "../ui/icons";

export function SectionHeader({ eyebrow, title, href, linkLabel }: { eyebrow?: string; title: string; href?: string; linkLabel?: string }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
      <div>
        {eyebrow && <p className="eyebrow mb-2">{eyebrow}</p>}
        <h2 className="h-section">{title}</h2>
      </div>
      {href && (
        <Link href={href} className="group inline-flex shrink-0 items-center gap-2 text-[12px] uppercase tracking-[0.16em]">
          {linkLabel}
          <IconArrow className="size-4 transition group-hover:translate-x-1" />
        </Link>
      )}
    </div>
  );
}

/** Horizontal rail on mobile (swipe), grid on desktop. */
export function ProductRail({ items, locale, dict }: { items: ProductCardData[]; locale: Locale; dict: Dictionary }) {
  return (
    <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none] sm:-mx-6 sm:px-6 md:mx-0 md:grid md:grid-cols-4 md:gap-5 md:overflow-visible md:px-0">
      {items.map((p) => (
        <div key={p.id} className="w-[62%] shrink-0 snap-start sm:w-[40%] md:w-auto">
          <ProductCard p={p} locale={locale} dict={dict} />
        </div>
      ))}
    </div>
  );
}
