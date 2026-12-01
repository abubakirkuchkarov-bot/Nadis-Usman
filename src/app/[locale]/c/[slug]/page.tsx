import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { isLocale, tr } from "@/lib/i18n/config";
import { Listing } from "@/components/store/listing";
import { pageMeta } from "@/lib/seo";
import { prisma } from "@/server/db";
import { getDictionary } from "@/lib/i18n";

async function load(slug: string) {
  return prisma.category.findFirst({ where: { slug, isActive: true }, include: { parent: true } });
}

export async function generateMetadata({ params }: PageProps<"/[locale]/c/[slug]">): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!isLocale(locale)) return {};
  const c = await load(slug);
  if (!c) return {};
  return pageMeta(locale, `/c/${slug}`, tr(c, "name", locale), tr(c, "description", locale) || getDictionary(locale).meta.description, c.imageUrl);
}

export default async function CategoryPage({ params, searchParams }: PageProps<"/[locale]/c/[slug]">) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const c = await load(slug);
  if (!c) notFound();
  return (
    <Suspense>
      <Listing
        locale={locale}
        title={tr(c, "name", locale)}
        eyebrow={c.parent ? tr(c.parent, "name", locale) : undefined}
        description={tr(c, "description", locale) || undefined}
        filter={{ categorySlugs: [slug] }}
        searchParams={await searchParams}
        basePath={`/${locale}/c/${slug}`}
      />
    </Suspense>
  );
}
