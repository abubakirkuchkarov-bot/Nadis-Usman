import Link from "next/link";
import { listProducts, type ListingFilter } from "@/server/catalog";
import { prisma } from "@/server/db";
import type { Locale } from "@/lib/i18n/config";
import { tr } from "@/lib/i18n/config";
import { getDictionary, fmt } from "@/lib/i18n";
import { ProductGrid } from "./product-card";
import { ListingControls } from "./listing-controls";

type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const SORTS = ["new", "price_asc", "price_desc", "popular"] as const;

export async function Listing({ locale, title, eyebrow, description, filter, searchParams, basePath }: { locale: Locale; title: string; eyebrow?: string; description?: string; filter: ListingFilter; searchParams: SP; basePath: string }) {
  const d = getDictionary(locale);
  const sortRaw = one(searchParams.sort);
  const sort = SORTS.includes(sortRaw as (typeof SORTS)[number]) ? (sortRaw as ListingFilter["sort"]) : filter.sort;
  const page = Math.max(1, Number(one(searchParams.page)) || 1);
  const size = one(searchParams.size)?.slice(0, 10);
  const color = one(searchParams.color)?.slice(0, 10);
  const [res, sizes, colors] = await Promise.all([
    listProducts({ ...filter, sort, page, size, color }, locale),
    prisma.size.findMany({ orderBy: { sortOrder: "asc" } }),
    prisma.color.findMany({ orderBy: { sortOrder: "asc" } }),
  ]);
  const qs = (p: number) => {
    const s = new URLSearchParams();
    for (const [k, v] of Object.entries(searchParams)) if (typeof v === "string" && k !== "page") s.set(k, v);
    if (p > 1) s.set("page", String(p));
    const str = s.toString();
    return `${basePath}${str ? `?${str}` : ""}`;
  };
  return (
    <div className="container-x pb-10 pt-10 sm:pt-14">
      <header className="mb-8">
        {eyebrow && <p className="eyebrow mb-2">{eyebrow}</p>}
        <h1 className="font-display text-4xl font-light sm:text-5xl">{title}</h1>
        {description && <p className="mt-3 max-w-2xl text-ink-soft">{description}</p>}
      </header>
      <ListingControls
        total={fmt(d.catalog.count, { n: res.total })}
        sort={sort ?? "new"}
        size={size ?? ""}
        color={color ?? ""}
        sizes={sizes.map((s) => ({ value: s.code, label: tr(s, "label", locale) || s.code }))}
        colors={colors.map((c) => ({ value: c.code, label: tr(c, "name", locale), hex: c.hex }))}
      />
      {res.items.length ? (
        <ProductGrid items={res.items} locale={locale} dict={d} priorityCount={4} />
      ) : (
        <div className="py-20 text-center">
          {/* An empty section without filters is waiting for products, not a failed search. */}
          <p className="text-muted">{size || color || filter.q ? d.catalog.noResults : d.catalog.emptySection}</p>
          {!size && !color && !filter.q && !basePath.endsWith("/clothing") && (
            <Link href={`/${locale}/clothing`} className="btn-outline mt-6">{d.catalog.clothingTitle}</Link>
          )}
        </div>
      )}
      {res.pages > 1 && (
        <nav className="mt-14 flex items-center justify-center gap-2" aria-label={d.common.page}>
          {Array.from({ length: res.pages }, (_, i) => i + 1).map((p) => (
            <Link key={p} href={qs(p)} aria-current={p === res.page ? "page" : undefined} className={`grid size-10 place-items-center border text-sm ${p === res.page ? "border-ink bg-ink text-ivory" : "border-line hover:border-ink"}`}>
              {p}
            </Link>
          ))}
        </nav>
      )}
    </div>
  );
}
