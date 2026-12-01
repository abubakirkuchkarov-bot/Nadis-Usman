import type { Metadata } from "next";
import { locales, ogLocale, type Locale } from "./i18n/config";

export function siteUrl(): string {
  return (process.env.APP_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000")).replace(/\/$/, "");
}

/** Canonical + hreflang alternates for a locale-independent path like "/p/elegant-dress". */
export function alternates(locale: Locale, path: string): Metadata["alternates"] {
  const languages: Record<string, string> = {};
  for (const l of locales) languages[l] = `${siteUrl()}/${l}${path}`;
  languages["x-default"] = `${siteUrl()}/ru${path}`;
  return { canonical: `${siteUrl()}/${locale}${path}`, languages };
}

export function pageMeta(locale: Locale, path: string, title: string, description: string, image?: string | null): Metadata {
  return {
    title,
    description,
    alternates: alternates(locale, path),
    openGraph: {
      title,
      description,
      url: `${siteUrl()}/${locale}${path}`,
      siteName: "NADISOSMAN",
      locale: ogLocale[locale],
      type: "website",
      ...(image ? { images: [{ url: image.startsWith("http") ? image : `${siteUrl()}${image}` }] } : {}),
    },
    twitter: { card: "summary_large_image", title, description },
  };
}
