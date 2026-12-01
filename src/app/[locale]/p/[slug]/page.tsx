import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { isLocale, tr } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n";
import { getProductBySlug, relatedProducts, toCard } from "@/server/catalog";
import { pageMeta, siteUrl } from "@/lib/seo";
import { primaryImageUrl, srcSet } from "@/server/media/urls";
import { ProductDetail, type PdpData } from "@/components/store/product-detail";
import { ProductRail, SectionHeader } from "@/components/store/sections";
import { telegramUsername } from "@/server/telegram/link";

export async function generateMetadata({ params }: PageProps<"/[locale]/p/[slug]">): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!isLocale(locale)) return {};
  const p = await getProductBySlug(slug);
  if (!p) return {};
  const title = tr(p, "seoTitle", locale) || tr(p, "name", locale);
  const desc = (tr(p, "seoDescription", locale) || tr(p, "description", locale)).slice(0, 160);
  const img = p.images[0] ? primaryImageUrl(p.images[0], 1080) : null;
  return pageMeta(locale, `/p/${slug}`, title, desc, img);
}

export default async function ProductPage({ params }: PageProps<"/[locale]/p/[slug]">) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const p = await getProductBySlug(slug);
  if (!p) notFound();
  const d = getDictionary(locale);
  const name = tr(p, "name", locale);

  const colors = new Map<string, PdpData["colors"][number]>();
  const sizes = new Map<string, PdpData["sizes"][number]>();
  for (const v of p.variants) {
    colors.set(v.color.code, { code: v.color.code, id: v.color.id, name: tr(v.color, "name", locale), hex: v.color.hex });
    sizes.set(v.size.code, { code: v.size.code, label: tr(v.size, "label", locale) || v.size.code, sort: v.size.sortOrder });
  }
  const data: PdpData = {
    id: p.id,
    sku: p.sku,
    name,
    description: tr(p, "description", locale),
    price: p.price,
    compareAtPrice: p.compareAtPrice && p.compareAtPrice > p.price ? p.compareAtPrice : null,
    isNew: p.isNew,
    categoryName: tr(p.category, "name", locale),
    telegram: telegramUsername(),
    images: p.images
      .map((i) => ({ id: i.id, colorId: i.colorId, src: primaryImageUrl(i, 1080) ?? "", srcSet: srcSet(i), blur: i.blurDataUrl, alt: tr(i, "alt", locale) || name, width: i.width, height: i.height }))
      .filter((i) => i.src),
    colors: [...colors.values()],
    sizes: [...sizes.values()].sort((a, b) => a.sort - b.sort),
    variants: p.variants.map((v) => ({ id: v.id, sku: v.sku, color: v.color.code, size: v.size.code, stock: v.stock, price: v.priceOverride ?? p.price })),
  };

  const recs = p.recommendations.map((r) => r.recommended).filter((r) => r.status === "ACTIVE").map((r) => toCard(r, locale));
  const related = recs.length >= 4 ? recs.slice(0, 4) : [...recs, ...(await relatedProducts(p.id, p.categoryId, locale, 8))].filter((x, i, a) => a.findIndex((y) => y.id === x.id) === i).slice(0, 4);

  const url = `${siteUrl()}/${locale}/p/${p.slug}`;
  const inStock = p.variants.some((v) => v.stock > 0);
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name,
    sku: p.sku,
    description: tr(p, "description", locale).slice(0, 5000),
    image: data.images.slice(0, 6).map((i) => (i.src.startsWith("http") ? i.src : `${siteUrl()}${i.src}`)),
    brand: { "@type": "Brand", name: "NADISOSMAN" },
    category: data.categoryName,
    offers: {
      "@type": "AggregateOffer",
      url,
      priceCurrency: "UZS",
      lowPrice: Math.min(...data.variants.map((v) => v.price), p.price),
      highPrice: Math.max(...data.variants.map((v) => v.price), p.price),
      offerCount: data.variants.length,
      availability: inStock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      itemCondition: "https://schema.org/NewCondition",
    },
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <div className="container-x pt-4 sm:pt-6">
        <nav aria-label="Breadcrumb" className="mb-4 text-[12px] text-muted">
          <ol className="flex flex-wrap gap-1.5">
            <li><Link href={`/${locale}`} className="hover:text-ink">{d.nav.home}</Link> /</li>
            {p.category.parent && <li><Link href={`/${locale}/c/${p.category.parent.slug}`} className="hover:text-ink">{tr(p.category.parent, "name", locale)}</Link> /</li>}
            <li><Link href={`/${locale}/c/${p.category.slug}`} className="hover:text-ink">{data.categoryName}</Link> /</li>
            <li aria-current="page" className="text-ink">{name}</li>
          </ol>
        </nav>
        <Suspense>
          <ProductDetail data={data} />
        </Suspense>
      </div>
      {related.length > 0 && (
        <section className="container-x pt-20">
          <SectionHeader title={d.common.youMayLike} />
          <ProductRail items={related} locale={locale} dict={d} />
        </section>
      )}
    </>
  );
}
