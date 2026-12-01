import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Cormorant_Garamond, Manrope } from "next/font/google";
import Script from "next/script";
import "../globals.css";
import { isLocale, locales, htmlLang, tr } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n";
import { StoreProvider } from "@/components/store/store-provider";
import { Header } from "@/components/store/header";
import { Footer } from "@/components/store/footer";
import { getCustomer } from "@/server/auth/customer";
import { activeBanners, navCategories } from "@/server/catalog";
import { getAllSettings } from "@/server/settings";
import { siteUrl } from "@/lib/seo";
import { telegramUsername } from "@/server/telegram/link";

const display = Cormorant_Garamond({ subsets: ["latin", "cyrillic"], weight: ["300", "400", "500"], variable: "--font-display-serif", display: "swap" });
const body = Manrope({ subsets: ["latin", "cyrillic"], weight: ["400", "500", "600"], variable: "--font-body", display: "swap" });

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: LayoutProps<"/[locale]">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const d = getDictionary(locale);
  return {
    metadataBase: new URL(siteUrl()),
    title: { default: d.meta.title, template: "%s — NADISOSMAN" },
    description: d.meta.description,
    applicationName: "NADISOSMAN",
    formatDetection: { telephone: false },
  };
}

export const viewport: Viewport = { themeColor: "#fbf9f5", width: "device-width", initialScale: 1 };

export default async function StoreLayout({ children, params }: LayoutProps<"/[locale]">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const dict = getDictionary(locale);
  const [customer, strip, cats, settings] = await Promise.all([getCustomer(), activeBanners("PROMO_STRIP"), navCategories(), getAllSettings()]);
  const clothingParent = cats.find((c) => c.slug === "clothing");
  const clothing = cats.filter((c) => clothingParent && c.parentId === clothingParent.id).map((c) => ({ slug: c.slug, name: tr(c, "name", locale) }));
  const promo = strip[0] ? { text: tr(strip[0], "title", locale), href: strip[0].href } : null;
  const ga = process.env.NEXT_PUBLIC_GA4_ID;
  const pixel = process.env.NEXT_PUBLIC_META_PIXEL_ID;

  return (
    <html lang={htmlLang[locale]} className={`${display.variable} ${body.variable}`}>
      <body className="flex min-h-dvh flex-col">
        <StoreProvider locale={locale} dict={dict} signedIn={Boolean(customer)}>
          <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-[90] focus:bg-ink focus:p-3 focus:text-ivory">Skip to content</a>
          <Suspense>
            <Header promo={promo} clothing={clothing} />
          </Suspense>
          <main id="main" className="flex-1">{children}</main>
          <Footer
            locale={locale}
            dict={dict}
            telegram={telegramUsername()}
            instagram={String(settings["store.instagram"] ?? "")}
            phone={String(settings["store.phone"] ?? "")}
            email={String(settings["store.email"] ?? "")}
          />
        </StoreProvider>
        {ga && (
          <>
            <Script src={`https://www.googletagmanager.com/gtag/js?id=${ga}`} strategy="afterInteractive" />
            <Script id="ga4" strategy="afterInteractive">{`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}window.gtag=gtag;gtag('js',new Date());gtag('config',${JSON.stringify(ga)});`}</Script>
          </>
        )}
        {pixel && (
          <Script id="meta-pixel" strategy="afterInteractive">{`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init',${JSON.stringify(pixel)});fbq('track','PageView');`}</Script>
        )}
      </body>
    </html>
  );
}
