import type { MetadataRoute } from "next";
import { prisma } from "@/server/db";
import { locales } from "@/lib/i18n/config";
import { siteUrl } from "@/lib/seo";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl();
  const entry = (path: string, lastModified?: Date, priority = 0.6): MetadataRoute.Sitemap[number] => ({
    url: `${base}/ru${path}`,
    lastModified,
    priority,
    alternates: { languages: Object.fromEntries(locales.map((l) => [l, `${base}/${l}${path}`])) },
  });
  const [products, categories, collections] = await Promise.all([
    prisma.product.findMany({ where: { status: "ACTIVE" }, select: { slug: true, updatedAt: true } }),
    prisma.category.findMany({ where: { isActive: true }, select: { slug: true, updatedAt: true } }),
    prisma.collection.findMany({ where: { isActive: true }, select: { slug: true } }),
  ]);
  return [
    entry("", undefined, 1),
    ...["/new", "/clothing", "/sale", "/bestsellers"].map((p) => entry(p, undefined, 0.8)),
    ...categories.map((c) => entry(`/c/${c.slug}`, c.updatedAt, 0.8)),
    ...collections.map((c) => entry(`/collections/${c.slug}`, undefined, 0.7)),
    ...products.map((p) => entry(`/p/${p.slug}`, p.updatedAt, 0.9)),
    ...["delivery", "returns", "about", "contacts", "privacy", "terms"].map((k) => entry(`/pages/${k}`, undefined, 0.3)),
  ];
}
