import Link from "next/link";
import type { Dictionary } from "@/lib/i18n";
import type { Locale } from "@/lib/i18n/config";
import { IconInstagram, IconTelegram } from "../ui/icons";
import { NewsletterForm } from "./newsletter-form";

export function Footer({ locale, dict, sections, telegram, instagram, phone, email, address }: { locale: Locale; dict: Dictionary; sections: { slug: string; name: string }[]; telegram: string; instagram: string; phone: string; email: string; address: string }) {
  const L = (p: string) => `/${locale}${p}`;
  return (
    <footer className="mt-24 bg-ink text-ivory">
      <div className="container-x grid gap-12 py-16 md:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1.4fr]">
        <div className="space-y-5">
          <p className="font-display text-3xl tracking-[0.22em]">NADISOSMAN</p>
          <p className="max-w-sm text-sm leading-relaxed text-ivory/70">{dict.footer.about}</p>
          <div className="flex gap-3">
            <a href={`https://t.me/${telegram}`} target="_blank" rel="noopener noreferrer" className="grid size-10 place-items-center border border-ivory/25 hover:bg-ivory hover:text-ink" aria-label="Telegram"><IconTelegram /></a>
            {instagram && <a href={instagram} target="_blank" rel="noopener noreferrer" className="grid size-10 place-items-center border border-ivory/25 hover:bg-ivory hover:text-ink" aria-label="Instagram"><IconInstagram /></a>}
          </div>
        </div>
        <div>
          <h3 className="eyebrow mb-5 text-ivory/60">{dict.footer.shop}</h3>
          <ul className="space-y-3 text-sm">
            <li><Link href={L("/new")} className="hover:underline">{dict.nav.new}</Link></li>
            <li><Link href={L("/bestsellers")} className="hover:underline">{dict.nav.bestsellers}</Link></li>
            {sections.map((s) => (
              <li key={s.slug}><Link href={L(`/c/${s.slug}`)} className="hover:underline">{s.name}</Link></li>
            ))}
            <li><Link href={L("/sale")} className="hover:underline">{dict.nav.sale}</Link></li>
          </ul>
        </div>
        <div>
          <h3 className="eyebrow mb-5 text-ivory/60">{dict.footer.help}</h3>
          <ul className="space-y-3 text-sm">
            <li><Link href={L("/pages/delivery")} className="hover:underline">{dict.footer.delivery}</Link></li>
            <li><Link href={L("/pages/returns")} className="hover:underline">{dict.footer.returns}</Link></li>
            <li><Link href={L("/orders")} className="hover:underline">{dict.nav.orders}</Link></li>
            <li><Link href={L("/pages/about")} className="hover:underline">{dict.footer.aboutUs}</Link></li>
            <li><Link href={L("/pages/contacts")} className="hover:underline">{dict.footer.contacts}</Link></li>
          </ul>
        </div>
        <div className="space-y-4">
          <h3 className="eyebrow text-ivory/60">{dict.home.newsletterTitle}</h3>
          <p className="text-sm text-ivory/70">{dict.home.newsletterText}</p>
          <NewsletterForm dark />
          <ul className="space-y-1 pt-2 text-sm text-ivory/70">
            <li><a className="hover:underline" href={`https://t.me/${telegram}`} target="_blank" rel="noopener noreferrer">{dict.footer.writeTelegram}: @{telegram}</a></li>
            {address && <li><Link className="hover:underline" href={L("/pages/contacts")}>{address}</Link></li>}
            {phone && <li><a className="hover:underline" href={`tel:${phone.replace(/\s/g, "")}`}>{phone}</a></li>}
            {email && <li><a className="hover:underline" href={`mailto:${email}`}>{email}</a></li>}
          </ul>
        </div>
      </div>
      <div className="border-t border-ivory/10">
        <div className="container-x flex flex-col gap-3 py-6 text-[12px] text-ivory/50 sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} NADISOSMAN_UZB. {dict.footer.rights}</p>
          <div className="flex gap-5">
            <Link href={L("/pages/privacy")} className="hover:text-ivory">{dict.footer.privacy}</Link>
            <Link href={L("/pages/terms")} className="hover:text-ivory">{dict.footer.terms}</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
