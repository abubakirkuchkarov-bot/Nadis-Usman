import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { isLocale, tr } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n";
import { Listing } from "@/components/store/listing";
import { pageMeta } from "@/lib/seo";
import { prisma } from "@/server/db";

export async function generateMetadata({ params }: PageProps<"/[locale]/collections/[slug]">): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!isLocale(locale)) return {};
  const c = await prisma.collection.findFirst({ where: { slug, isActive: true } });
  if (!c) return {};
  return pageMeta(locale, `/collections/${slug}`, tr(c, "name", locale), tr(c, "description", locale), c.imageUrl);
}

export default async function CollectionPage({ params, searchParams }: PageProps<"/[locale]/collections/[slug]">) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const c = await prisma.collection.findFirst({ where: { slug, isActive: true } });
  if (!c) notFound();
  return (
    <Suspense>
      <Listing
        locale={locale}
        eyebrow={getDictionary(locale).nav.collections}
        title={tr(c, "name", locale)}
        description={tr(c, "description", locale) || undefined}
        filter={{ collectionSlug: slug }}
        searchParams={await searchParams}
        basePath={`/${locale}/collections/${slug}`}
      />
    </Suspense>
  );
}
