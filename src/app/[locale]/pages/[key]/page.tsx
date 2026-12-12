import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isLocale, tr } from "@/lib/i18n/config";
import { prisma } from "@/server/db";
import { pageMeta } from "@/lib/seo";
import { getDictionary } from "@/lib/i18n";
import { getSetting } from "@/server/settings";
import { readLocation } from "@/lib/store-location";
import { FindUs } from "@/components/store/find-us";

const PAGES = ["delivery", "returns", "privacy", "terms", "about", "contacts"] as const;

async function load(key: string) {
  if (!(PAGES as readonly string[]).includes(key)) return null;
  const [title, body] = await Promise.all([
    prisma.contentBlock.findUnique({ where: { key: `page.${key}.title` } }),
    prisma.contentBlock.findUnique({ where: { key: `page.${key}` } }),
  ]);
  if (!title || !body) return null;
  return { title, body };
}

export async function generateMetadata({ params }: PageProps<"/[locale]/pages/[key]">): Promise<Metadata> {
  const { locale, key } = await params;
  if (!isLocale(locale)) return {};
  const p = await load(key);
  if (!p) return {};
  return pageMeta(locale, `/pages/${key}`, tr(p.title, "value", locale), tr(p.body, "value", locale).slice(0, 160));
}

/** Content pages are edited in Admin → Content. Text is rendered as plain paragraphs (no HTML → no XSS). */
export default async function ContentPage({ params }: PageProps<"/[locale]/pages/[key]">) {
  const { locale, key } = await params;
  if (!isLocale(locale)) notFound();
  const p = await load(key);
  if (!p) notFound();
  const paragraphs = tr(p.body, "value", locale).split(/\n{2,}/);
  const [locationRaw, phone, instagram] = key === "contacts"
    ? await Promise.all([getSetting("store.location"), getSetting("store.phone"), getSetting("store.instagram")])
    : ["", "", ""];
  const location = readLocation(locationRaw);
  return (
    <>
    <article className="container-x max-w-3xl py-12 sm:py-16">
      <h1 className="font-display text-[clamp(1.75rem,9vw,2.25rem)] font-light leading-tight sm:text-5xl">{tr(p.title, "value", locale)}</h1>
      <div className="mt-8 space-y-5 text-[15px] leading-relaxed text-ink-soft">
        {paragraphs.map((para, i) =>
          para.startsWith("## ") ? (
            <h2 key={i} className="pt-4 font-display text-2xl text-ink">{para.slice(3)}</h2>
          ) : (
            <p key={i} className="whitespace-pre-line">{para}</p>
          ),
        )}
      </div>
    </article>
    {location && (
      <section className="container-x">
        <FindUs location={location} locale={locale} dict={getDictionary(locale)} phone={phone} instagram={instagram} />
      </section>
    )}
    </>
  );
}
