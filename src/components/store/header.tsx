"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useStore } from "./store-provider";
import { IconBag, IconClose, IconHeart, IconMenu, IconSearch, IconUser } from "../ui/icons";
import { locales, localeShort, type Locale } from "@/lib/i18n/config";
import { MiniCart } from "./mini-cart";

export type NavCategory = { slug: string; name: string };

export function Header({ promo, clothing }: { promo: { text: string; href: string } | null; clothing: NavCategory[] }) {
  const { locale, dict, cart, wishlist, setCartOpen } = useStore();
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  useEffect(() => {
    document.body.style.overflow = menuOpen || searchOpen ? "hidden" : "";
  }, [menuOpen, searchOpen]);

  const L = (p: string) => `/${locale}${p}`;
  const nav = [
    { href: L("/new"), label: dict.nav.new },
    { href: L("/bestsellers"), label: dict.nav.bestsellers },
    { href: L("/clothing"), label: dict.nav.clothing, children: clothing },
    { href: L("/sale"), label: dict.nav.sale, accent: true },
  ];
  const isActive = (href: string) => pathname === href || pathname.startsWith(href + "/");

  return (
    <>
      {promo && (
        <Link href={promo.href || L("/new")} className="block bg-ink py-2 text-center text-[11px] uppercase tracking-[0.18em] text-ivory">
          {promo.text}
        </Link>
      )}
      <header className={`sticky top-0 z-40 border-b transition-colors duration-300 ${scrolled ? "border-line bg-ivory/95 backdrop-blur" : "border-transparent bg-ivory"}`}>
        <div className="container-x flex h-16 items-center gap-2 sm:gap-4 lg:h-[72px]">
          <button className="-ml-2 grid size-10 place-items-center xl:hidden" onClick={() => setMenuOpen(true)} aria-label={dict.nav.menu}>
            <IconMenu />
          </button>
          <Link href={L("")} className="whitespace-nowrap font-display text-[clamp(16px,5.4vw,22px)] tracking-[0.16em] sm:text-2xl sm:tracking-[0.22em] xl:mr-8" aria-label="NADISOSMAN — home">
            NADISOSMAN
          </Link>
          <nav className="hidden flex-1 items-center gap-7 xl:flex" aria-label="Main">
            {nav.map((n) => (
              <div key={n.href} className="group relative">
                <Link
                  href={n.href}
                  className={`py-6 text-[12px] font-medium uppercase tracking-[0.16em] transition hover:text-taupe ${n.accent ? "text-sale" : ""} ${isActive(n.href) ? "underline underline-offset-8" : ""}`}
                >
                  {n.label}
                </Link>
                {n.children && n.children.length > 0 && (
                  <div className="invisible absolute left-0 top-full z-50 min-w-56 border border-line bg-ivory p-5 opacity-0 shadow-sm transition group-hover:visible group-hover:opacity-100">
                    <ul className="space-y-3">
                      {n.children.map((c) => (
                        <li key={c.slug}>
                          <Link href={L(`/c/${c.slug}`)} className="whitespace-nowrap text-sm hover:text-taupe">{c.name}</Link>
                        </li>
                      ))}
                      <li className="border-t border-line pt-3">
                        <Link href={n.href} className="text-sm font-medium">{dict.common.viewAll}</Link>
                      </li>
                    </ul>
                  </div>
                )}
              </div>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-0.5 sm:gap-1">
            <LanguageSwitcher className="mr-1 hidden sm:flex" />
            <button className="grid size-10 place-items-center" onClick={() => setSearchOpen(true)} aria-label={dict.nav.search}>
              <IconSearch />
            </button>
            <Link href={L("/account")} className="hidden size-10 place-items-center sm:grid" aria-label={dict.nav.account}>
              <IconUser />
            </Link>
            <Link href={L("/wishlist")} className="relative grid size-10 place-items-center" aria-label={dict.nav.wishlist}>
              <IconHeart />
              {wishlist.size > 0 && <Count n={wishlist.size} />}
            </Link>
            <button className="relative grid size-10 place-items-center" onClick={() => setCartOpen(true)} aria-label={dict.nav.cart}>
              <IconBag />
              {cart && cart.count > 0 && <Count n={cart.count} />}
            </button>
          </div>
        </div>
      </header>

      {menuOpen && (
        <div className="fixed inset-0 z-50 xl:hidden" role="dialog" aria-modal="true" aria-label={dict.nav.menu}>
          <div className="absolute inset-0 animate-fade-in bg-ink/40" onClick={() => setMenuOpen(false)} />
          <div className="absolute inset-y-0 left-0 flex w-[88%] max-w-sm animate-fade-up flex-col bg-ivory">
            <div className="flex h-16 items-center justify-between border-b border-line px-4">
              <span className="font-display text-xl tracking-[0.22em]">NADISOSMAN</span>
              <button className="grid size-10 place-items-center" onClick={() => setMenuOpen(false)} aria-label={dict.nav.close}>
                <IconClose />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-4 py-4" onClick={(e) => (e.target as HTMLElement).closest("a") && setMenuOpen(false)}>
              <ul className="divide-y divide-line">
                <li><Link className="block py-4 text-lg" href={L("")}>{dict.nav.home}</Link></li>
                {nav.map((n) => (
                  <li key={n.href}>
                    <Link className={`block py-4 text-lg ${n.accent ? "text-sale" : ""}`} href={n.href}>{n.label}</Link>
                    {n.children && n.children.length > 0 && (
                      <ul className="-mt-2 mb-3 pl-1">
                        {n.children.map((c) => (
                          <li key={c.slug}><Link className="block py-1.5 text-sm text-ink-soft" href={L(`/c/${c.slug}`)}>{c.name}</Link></li>
                        ))}
                      </ul>
                    )}
                  </li>
                ))}
                <li><Link className="block py-4 text-lg" href={L("/wishlist")}>{dict.nav.wishlist}</Link></li>
                <li><Link className="block py-4 text-lg" href={L("/cart")}>{dict.nav.cart}</Link></li>
                <li><Link className="block py-4 text-lg" href={L("/orders")}>{dict.nav.orders}</Link></li>
                <li><Link className="block py-4 text-lg" href={L("/account")}>{dict.nav.account}</Link></li>
              </ul>
            </nav>
            <div className="border-t border-line p-4">
              <LanguageSwitcher />
            </div>
          </div>
        </div>
      )}

      {searchOpen && <SearchOverlay onClose={() => setSearchOpen(false)} />}
      <MiniCart />
    </>
  );
}

function Count({ n }: { n: number }) {
  return (
    <span className="absolute right-0.5 top-0.5 grid min-w-[18px] place-items-center rounded-full bg-ink px-1 text-[10px] leading-[18px] text-ivory">{n > 99 ? "99+" : n}</span>
  );
}

/** Switches the locale prefix and keeps the path and query (selected colour/size etc.). Cart and wishlist are not tied to the locale. */
export function LanguageSwitcher({ className = "" }: { className?: string }) {
  const { locale } = useStore();
  const pathname = usePathname();
  const search = useSearchParams();
  const qs = search.toString();
  const hrefFor = (l: Locale) => {
    const rest = pathname.replace(/^\/(ru|uz|en)(?=\/|$)/, "");
    return `/${l}${rest}${qs ? `?${qs}` : ""}`;
  };
  return (
    <div className={`flex items-center gap-1 text-[12px] tracking-[0.12em] ${className}`}>
      {locales.map((l) => (
        <Link
          key={l}
          href={hrefFor(l)}
          hrefLang={l}
          aria-current={l === locale ? "true" : undefined}
          className={`px-1.5 py-1 ${l === locale ? "font-semibold text-ink underline underline-offset-4" : "text-muted hover:text-ink"}`}
        >
          {localeShort[l]}
        </Link>
      ))}
    </div>
  );
}

function SearchOverlay({ onClose }: { onClose: () => void }) {
  const { locale, dict } = useStore();
  const router = useRouter();
  const [q, setQ] = useState("");
  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label={dict.nav.search}>
      <div className="absolute inset-0 animate-fade-in bg-ink/40" onClick={onClose} />
      <div className="relative animate-fade-up bg-ivory">
        <form
          className="container-x flex h-20 items-center gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!q.trim()) return;
            onClose();
            router.push(`/${locale}/search?q=${encodeURIComponent(q.trim())}`);
          }}
        >
          <IconSearch className="size-5 text-muted" />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={dict.catalog.searchPlaceholder}
            className="h-12 flex-1 bg-transparent text-lg outline-none"
            aria-label={dict.nav.search}
            maxLength={80}
          />
          <button type="button" onClick={onClose} className="grid size-10 place-items-center" aria-label={dict.nav.close}>
            <IconClose />
          </button>
        </form>
      </div>
    </div>
  );
}
