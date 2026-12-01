import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { isLocale } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n";
import { Listing } from "@/components/store/listing";

export async function generateMetadata({ params }: PageProps<"/[locale]/search">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  return { title: getDictionary(locale).catalog.searchTitle, robots: { index: false } };
}

export default async function SearchPage({ params, searchParams }: PageProps<"/[locale]/search">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const sp = await searchParams;
  const q = (typeof sp.q === "string" ? sp.q : "").slice(0, 80);
  const d = getDictionary(locale);
  return (
    <Suspense>
      <Listing locale={locale} title={q ? `«${q}»` : d.catalog.searchTitle} eyebrow={d.catalog.searchTitle} filter={{ q }} searchParams={sp} basePath={`/${locale}/search`} />
    </Suspense>
  );
}
