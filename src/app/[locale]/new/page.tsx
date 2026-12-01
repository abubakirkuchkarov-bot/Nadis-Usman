import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { isLocale } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n";
import { Listing } from "@/components/store/listing";
import { pageMeta } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[locale]/new">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const d = getDictionary(locale);
  return pageMeta(locale, "/new", d.catalog.newTitle, d.meta.description);
}

export default async function Page({ params, searchParams }: PageProps<"/[locale]/new">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const d = getDictionary(locale);
  return (
    <Suspense>
      <Listing locale={locale} title={d.catalog.newTitle} filter={{ isNew: true }} searchParams={await searchParams} basePath={`/${locale}/new`} />
    </Suspense>
  );
}
