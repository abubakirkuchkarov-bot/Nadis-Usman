import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isLocale, tr } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n";
import { activeBanners, contentBlocks, listProducts } from "@/server/catalog";
import { prisma } from "@/server/db";
import { ProductRail, SectionHeader } from "@/components/store/sections";
import { NewsletterForm } from "@/components/store/newsletter-form";
import { pageMeta } from "@/lib/seo";
import { getSetting } from "@/server/settings";
import { FindUs } from "@/components/store/find-us";
import { readLocation } from "@/lib/store-location";
import { IconInstagram } from "@/components/ui/icons";


export async function generateMetadata({ params }: PageProps<"/[locale]">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const d = getDictionary(locale);
  return pageMeta(locale, "", d.meta.title, d.meta.description);
}

export default async function Home({ params }: PageProps<"/[locale]">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const d = getDictionary(locale);
  const L = (p: string) => `/${locale}${p}`;

  const [hero, collections, fresh, namaz, best, sale, rec, categories, insta, blocks, instagramUrl, phone, locationRaw] = await Promise.all([
    activeBanners("HERO"),
    prisma.collection.findMany({ where: { isActive: true }, orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }], take: 3 }),
    listProducts({ isNew: true, perPage: 8 }, locale),
    listProducts({ categorySlugs: ["namazniki-premium", "namazniki"], perPage: 4 }, locale),
    listProducts({ bestsellers: true, perPage: 8 }, locale),
    listProducts({ onSale: true, perPage: 4 }, locale),
    listProducts({ sort: "popular", perPage: 4 }, locale),
    prisma.category.findMany({ where: { isActive: true, parent: { slug: "clothing" } }, orderBy: { sortOrder: "asc" }, take: 8 }),
    prisma.instagramPost.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" }, take: 6 }),
    contentBlocks(["home.hero.title", "home.hero.subtitle"]),
    getSetting("store.instagram"),
    getSetting("store.phone"),
    getSetting("store.location"),
  ]);

  const location = readLocation(locationRaw);
  const h = hero[0];
  const heroTitle = (h && tr(h, "title", locale)) || tr(blocks.get("home.hero.title") ?? {}, "value", locale) || d.home.heroTitle;
  const heroSub = (h && tr(h, "subtitle", locale)) || tr(blocks.get("home.hero.subtitle") ?? {}, "value", locale) || d.home.heroSubtitle;
  const heroCta = (h && tr(h, "cta", locale)) || d.home.heroCta;
  const heroHref = h?.href || L("/new");
  // A banner with only a vertical photo: shown whole beside the text (above it on phones), never cropped to a wide strip.
  const heroTall = h && !h.imageUrl ? h.mobileImageUrl : "";

  return (
    <>
      {/* Hero */}
      <section className="relative isolate overflow-hidden bg-milk">
        {h?.imageUrl ? (
          <picture>
            {h.mobileImageUrl && <source media="(max-width: 767px)" srcSet={h.mobileImageUrl} />}
            <img src={h.imageUrl} alt="" fetchPriority="high" className="absolute inset-0 -z-10 size-full object-cover" />
          </picture>
        ) : (
          <div aria-hidden className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_70%_20%,#efe4d4_0%,transparent_60%),radial-gradient(ellipse_at_10%_90%,#e9dccb_0%,transparent_55%)]" />
        )}
        {heroTall && (
          <div className="relative aspect-[4/5] sm:aspect-square lg:absolute lg:inset-y-0 lg:right-0 lg:aspect-auto lg:w-[46%]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={heroTall} alt="" fetchPriority="high" className="absolute inset-0 size-full object-cover object-bottom" />
          </div>
        )}
        {h?.imageUrl && <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-ink/55 via-ink/10 to-transparent" />}
        <div className={`container-x flex flex-col justify-end pb-14 sm:pb-20 ${heroTall ? "pt-10 lg:min-h-[78svh] lg:pt-24" : "min-h-[78svh] pt-24"} ${h?.imageUrl ? "text-ivory" : ""}`}>
          <p className="eyebrow mb-5 animate-fade-up !text-current opacity-80">NADISOSMAN · {new Date().getFullYear()}</p>
          <h1 className={`h-display animate-fade-up ${heroTall ? "lg:max-w-[50%]" : "max-w-4xl"} [animation-delay:80ms]`}>{heroTitle}</h1>
          <p className={`mt-6 max-w-xl animate-fade-up text-base leading-relaxed opacity-85 [animation-delay:160ms] sm:text-lg ${heroTall ? "lg:max-w-[42%]" : ""}`}>{heroSub}</p>
          <div className="mt-9 flex animate-fade-up flex-wrap gap-3 [animation-delay:240ms]">
            <Link href={heroHref} className={h?.imageUrl ? "btn-light" : "btn-primary"}>{heroCta}</Link>
            <Link href={L("/c/namazniki")} className={h?.imageUrl ? "btn border border-ivory text-ivory hover:bg-ivory hover:text-ink" : "btn-outline"}>{d.nav.namazniki}</Link>
          </div>
        </div>
      </section>

      {/* New collections */}
      {collections.length > 0 && (
        <section className="container-x pt-20">
          <SectionHeader eyebrow={d.nav.collections} title={d.home.newCollections} />
          <div className="grid gap-4 md:grid-cols-3">
            {collections.map((c, i) => (
              <Link key={c.id} href={L(`/collections/${c.slug}`)} className={`group relative block overflow-hidden bg-milk ${i === 0 ? "md:col-span-2 md:row-span-2" : ""}`}>
                <div className={`${i === 0 ? "aspect-[4/5] md:aspect-auto md:h-full md:min-h-[560px]" : "aspect-[4/5] md:aspect-[4/3]"}`}>
                  {c.imageUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={c.imageUrl} alt={tr(c, "name", locale)} loading="lazy" className="absolute inset-0 size-full object-cover transition duration-700 group-hover:scale-[1.03]" />
                  )}
                </div>
                <div className={`absolute inset-x-0 bottom-0 p-6 ${c.imageUrl ? "bg-gradient-to-t from-ink/60 to-transparent text-ivory" : ""}`}>
                  <h3 className="font-display text-3xl font-light">{tr(c, "name", locale)}</h3>
                  <span className="mt-2 inline-block text-[12px] uppercase tracking-[0.16em] underline underline-offset-4">{d.common.viewAll}</span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {fresh.items.length > 0 && (
        <section className="container-x pt-20">
          <SectionHeader eyebrow={d.common.new} title={d.home.newArrivals} href={L("/new")} linkLabel={d.common.viewAll} />
          <ProductRail items={fresh.items.slice(0, 8)} locale={locale} dict={d} />
        </section>
      )}

      {categories.length > 0 && (
        <section className="container-x pt-20">
          <SectionHeader title={d.home.categories} href={L("/clothing")} linkLabel={d.common.viewAll} />
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {categories.map((c, i) => (
              // With an odd count the first section takes two cells, so the grid has no empty corner.
              <Link key={c.id} href={L(`/c/${c.slug}`)} className={`group relative block overflow-hidden bg-milk ${i === 0 && categories.length % 2 === 1 ? "col-span-2 aspect-[3/2] lg:aspect-auto" : "aspect-[3/4]"}`}>
                {c.imageUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={c.imageUrl} alt="" loading="lazy" className="absolute inset-0 size-full object-cover transition duration-700 group-hover:scale-105" />
                )}
                <span className={`absolute inset-x-0 bottom-0 p-4 font-display text-xl ${c.imageUrl ? "bg-gradient-to-t from-ink/60 text-ivory" : ""}`}>{tr(c, "name", locale)}</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {namaz.items.length > 0 && (
        <section className="mt-20 bg-milk py-20">
          <div className="container-x grid grid-cols-1 gap-10 lg:grid-cols-[1fr_2.2fr] lg:items-center">
            <div className="max-w-md">
              <p className="eyebrow mb-3">NADISOSMAN</p>
              <h2 className="h-section">{d.home.namazniki}</h2>
              <p className="mt-4 leading-relaxed text-ink-soft">{d.home.namaznikiText}</p>
              <Link href={L("/c/namazniki")} className="btn-outline mt-8">{d.common.viewAll}</Link>
            </div>
            <ProductRail items={namaz.items} locale={locale} dict={d} />
          </div>
        </section>
      )}

      {best.items.length > 0 && (
        <section className="container-x pt-20">
          <SectionHeader eyebrow={d.common.bestseller} title={d.home.bestsellers} href={L("/bestsellers")} linkLabel={d.common.viewAll} />
          <ProductRail items={best.items.slice(0, 4)} locale={locale} dict={d} />
        </section>
      )}

      {sale.items.length > 0 && (
        <section className="container-x pt-20">
          <SectionHeader title={d.home.sale} href={L("/sale")} linkLabel={d.common.viewAll} />
          <ProductRail items={sale.items} locale={locale} dict={d} />
        </section>
      )}

      {rec.items.length > 0 && (
        <section className="container-x pt-20">
          <SectionHeader title={d.home.recommended} />
          <ProductRail items={rec.items} locale={locale} dict={d} />
        </section>
      )}

      {/* Benefits */}
      <section className="container-x pt-24">
        <h2 className="sr-only">{d.home.benefitsTitle}</h2>
        <div className="grid gap-px border border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
          {([1, 2, 3, 4] as const).map((n) => (
            <div key={n} className="bg-ivory p-8">
              <p className="font-display text-4xl text-sand-dark">0{n}</p>
              <h3 className="mt-4 text-[13px] font-semibold uppercase tracking-[0.14em]">{d.home[`benefit${n}`]}</h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-soft">{d.home[`benefit${n}Text`]}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Delivery */}
      <section className="container-x pt-20">
        <div className="grid gap-8 bg-ink p-8 text-ivory sm:p-12 lg:grid-cols-[1.2fr_1fr] lg:items-center">
          <div>
            <h2 className="font-display text-3xl font-light sm:text-4xl">{d.home.deliveryTitle}</h2>
            <p className="mt-4 max-w-xl leading-relaxed text-ivory/75">{d.home.deliveryText}</p>
          </div>
          <div className="lg:text-right">
            <Link href={L("/pages/delivery")} className="btn-light">{d.home.deliveryMore}</Link>
          </div>
        </div>
      </section>

      {/* Shop address */}
      {location && (
        <section className="container-x pt-20">
          <FindUs location={location} locale={locale} dict={d} phone={phone} instagram={instagramUrl} />
        </section>
      )}

      {/* Instagram */}
      {(insta.length > 0 || instagramUrl) && (
        <section className="container-x pt-20">
          <SectionHeader eyebrow="@nadisosman_uzb" title={d.home.instagram} href={instagramUrl || undefined} linkLabel={d.home.instagramCta} />
          {insta.length > 0 ? (
            <div className="grid grid-cols-3 gap-2 lg:grid-cols-6">
              {insta.map((p) => (
                <a key={p.id} href={p.href} target="_blank" rel="noopener noreferrer" className="group relative block aspect-square overflow-hidden bg-milk">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.imageUrl} alt="Instagram" loading="lazy" className="size-full object-cover transition duration-500 group-hover:scale-105" />
                  <span className="absolute inset-0 grid place-items-center bg-ink/0 text-ivory opacity-0 transition group-hover:bg-ink/30 group-hover:opacity-100"><IconInstagram className="size-7" /></span>
                </a>
              ))}
            </div>
          ) : (
            <a href={instagramUrl} target="_blank" rel="noopener noreferrer" className="btn-outline"><IconInstagram /> Instagram</a>
          )}
        </section>
      )}

      {/* Newsletter */}
      <section className="container-x pt-20">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="h-section">{d.home.newsletterTitle}</h2>
          <p className="mt-3 text-ink-soft">{d.home.newsletterText}</p>
          <div className="mt-8 text-left"><NewsletterForm /></div>
        </div>
      </section>
    </>
  );
}

