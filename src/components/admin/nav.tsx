"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { tk } from "@/lib/admin-i18n";
import { LangSwitch, useT } from "./lang";

type Item = { href: string; label: string; perm: string; icon: keyof typeof ICONS; badge?: "payments" | "fulfil" | "photos" };

/** Sections grouped the way the work flows: sell → catalogue → customers → promotion → store setup. */
const GROUPS: { title: string; items: Item[] }[] = [
  {
    title: tk("Продажи"),
    items: [
      { href: "/admin", label: tk("Обзор"), perm: "dashboard.view", icon: "home" },
      { href: "/admin/orders", label: tk("Заказы"), perm: "orders.view", icon: "orders", badge: "fulfil" },
      { href: "/admin/payments", label: tk("Платежи"), perm: "payments.view", icon: "payments", badge: "payments" },
    ],
  },
  {
    title: tk("Каталог"),
    items: [
      { href: "/admin/products", label: tk("Товары"), perm: "products.view", icon: "products" },
      { href: "/admin/photos", label: tk("Фотостудия"), perm: "products.edit", icon: "photos", badge: "photos" },
      { href: "/admin/categories", label: tk("Категории, цвета, размеры"), perm: "categories.edit", icon: "categories" },
      { href: "/admin/inventory", label: tk("Склад"), perm: "inventory.view", icon: "inventory" },
    ],
  },
  {
    title: tk("Клиенты"),
    items: [
      { href: "/admin/customers", label: tk("Клиенты (CRM)"), perm: "customers.view", icon: "customers" },
      { href: "/admin/loyalty", label: tk("Бонусы"), perm: "loyalty.edit", icon: "loyalty" },
    ],
  },
  {
    title: tk("Продвижение"),
    items: [
      { href: "/admin/discounts", label: tk("Скидки"), perm: "discounts.edit", icon: "discounts" },
      { href: "/admin/promos", label: tk("Промокоды"), perm: "promos.edit", icon: "promos" },
      { href: "/admin/marketing", label: tk("Маркетинг"), perm: "marketing.edit", icon: "marketing" },
      { href: "/admin/banners", label: tk("Баннеры"), perm: "banners.edit", icon: "banners" },
      { href: "/admin/content", label: tk("Контент сайта"), perm: "content.edit", icon: "content" },
      { href: "/admin/analytics", label: tk("Аналитика"), perm: "analytics.view", icon: "analytics" },
    ],
  },
  {
    title: tk("Магазин"),
    items: [
      { href: "/admin/shipping", label: tk("Доставка"), perm: "shipping.edit", icon: "shipping" },
      { href: "/admin/settings", label: tk("Настройки"), perm: "settings.edit", icon: "settings" },
      { href: "/admin/staff", label: tk("Сотрудники и роли"), perm: "staff.edit", icon: "staff" },
      { href: "/admin/notifications", label: tk("Telegram-уведомления"), perm: "staff.edit", icon: "telegram" },
      { href: "/admin/audit", label: tk("Журнал действий"), perm: "audit.view", icon: "audit" },
    ],
  },
];

const p = { fill: "none", stroke: "currentColor", strokeWidth: 1.3, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
const ICONS = {
  home: <path {...p} d="M4 11.5 12 5l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5h-5v5H5a1 1 0 0 1-1-1v-7.5Z" />,
  orders: <path {...p} d="M6 4h12v16H6zM9 8h6M9 12h6M9 16h3" />,
  payments: <path {...p} d="M3.5 7h17v10h-17zM3.5 10.5h17M7 14.5h3" />,
  products: <path {...p} d="M9 4c0 1.7 1.3 3 3 3s3-1.3 3-3l4.5 2.5-2 3.5-1.5-.8V20h-8V9.2l-1.5.8-2-3.5L9 4Z" />,
  photos: <path {...p} d="M4 7h3l1.5-2h7L17 7h3v12H4zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z" />,
  categories: <path {...p} d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" />,
  inventory: <path {...p} d="M3.5 8 12 4l8.5 4v9L12 21l-8.5-4zM3.5 8 12 12l8.5-4M12 12v9" />,
  customers: <path {...p} d="M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM2.5 20c.8-3.3 3.3-5 6.5-5s5.7 1.7 6.5 5M16 4.5a3.5 3.5 0 0 1 0 6.5M18 15c2 .6 3.2 2.3 3.5 5" />,
  loyalty: <path {...p} d="m12 4 2.4 5 5.4.7-4 3.7 1 5.4L12 16.2 7.2 18.8l1-5.4-4-3.7 5.4-.7z" />,
  discounts: <path {...p} d="M4 12.5V4h8.5L20 11.5 12.5 19zM8.5 8.5h.01" />,
  promos: <path {...p} d="M3.5 8.5V6h17v2.5a2.5 2.5 0 0 0 0 5V16h-17v-2.5a2.5 2.5 0 0 0 0-5ZM10 6v10" />,
  marketing: <path {...p} d="M4 10v4h3l6 4V6L7 10zM16.5 9.5a3.5 3.5 0 0 1 0 5" />,
  banners: <path {...p} d="M3.5 5h17v14h-17zM3.5 15l5-4.5 4 3.5 3-2.5 5 4" />,
  content: <path {...p} d="M5 4h10l4 4v12H5zM15 4v4h4M8 12h8M8 16h6" />,
  analytics: <path {...p} d="M4 20h16M6.5 16v-4M11 16V8M15.5 16v-6M20 16V5" />,
  shipping: <path {...p} d="M3 7h11v9H3zM14 10h4l3 3v3h-7zM7 19a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3ZM17.5 19a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z" />,
  settings: <path {...p} d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM19 12l1.8-1-1.5-3-2 .4-1.4-1.1L15.5 5h-3.2l-.4 2.3-1.5 1-2-.5-1.6 2.8L8.5 12l-1.6 1.4 1.6 2.8 2-.5 1.5 1 .4 2.3h3.2l.4-2.3 1.4-1 2 .4 1.5-3z" />,
  staff: <path {...p} d="M12 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM5 20c.9-3.6 3.6-5.5 7-5.5s6.1 1.9 7 5.5" />,
  audit: <path {...p} d="M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16ZM12 8v4.5l3 2" />,
  telegram: <path {...p} d="M20.5 4.5 3.5 11l6 2.3M20.5 4.5 17 19.5l-7.5-6.2M20.5 4.5l-11 8.8V18l2.9-2.8" />,
};

export type NavBadges = Partial<Record<NonNullable<Item["badge"]>, number>>;

export function AdminNav({ permissions, badges }: { permissions: string[]; badges: NavBadges }) {
  const pathname = usePathname();
  const t = useT();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onToggle = () => setOpen((v) => !v);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("admin-nav-toggle", onToggle);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("admin-nav-toggle", onToggle);
      window.removeEventListener("keydown", onKey);
    };
  }, []);
  const groups = GROUPS.map((g) => ({ ...g, items: g.items.filter((i) => permissions.includes(i.perm)) })).filter((g) => g.items.length);

  return (
    <>
      {open && <button type="button" aria-label={t("Закрыть меню")} className="fixed inset-0 z-30 bg-ink/30 lg:hidden" onClick={() => setOpen(false)} />}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-[268px] overflow-y-auto border-r border-line bg-paper transition-transform duration-300 lg:sticky lg:top-0 lg:z-auto lg:h-dvh lg:translate-x-0 ${open ? "translate-x-0" : "-translate-x-full"}`}
        aria-label={t("Разделы")}
      >
        <Link href="/admin" className="block px-7 pb-6 pt-8" onClick={() => setOpen(false)}>
          <span className="block font-display text-[22px] leading-none tracking-[0.3em]">NADISOSMAN</span>
          <span className="mt-2 block text-[10px] uppercase tracking-[0.28em] text-muted">{t("Панель управления")}</span>
        </Link>
        <nav className="pb-8" onClick={() => setOpen(false)}>
          {groups.map((g) => (
            <div key={g.title} className="mt-5 first:mt-0">
              <p className="px-7 pb-2 text-[10px] uppercase tracking-[0.22em] text-muted">{t(g.title)}</p>
              {g.items.map((i) => {
                const active = i.href === "/admin" ? pathname === "/admin" : pathname === i.href || pathname.startsWith(i.href + "/");
                const count = i.badge ? badges[i.badge] ?? 0 : 0;
                return (
                  <Link
                    key={i.href}
                    href={i.href}
                    aria-current={active ? "page" : undefined}
                    className={`group relative flex items-center gap-3 px-7 py-2 text-[13.5px] transition ${active ? "bg-milk/80 font-medium text-ink" : "text-ink-soft hover:bg-milk/50 hover:text-ink"}`}
                  >
                    {active && <span className="absolute inset-y-1.5 left-0 w-[2px] bg-ink" aria-hidden />}
                    <svg viewBox="0 0 24 24" className={`size-[17px] shrink-0 ${active ? "text-ink" : "text-taupe group-hover:text-ink"}`} aria-hidden>
                      {ICONS[i.icon]}
                    </svg>
                    <span className="flex-1">{t(i.label)}</span>
                    {count > 0 && <span className="min-w-5 rounded-full bg-ink px-1.5 text-center text-[10px] font-medium leading-5 text-ivory tabular-nums">{count > 99 ? "99+" : count}</span>}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
      </aside>
    </>
  );
}

/** Top bar: menu button (mobile), language, link to the shop, signed-in person and sign-out. */
export function AdminTopbar({ staff, logout }: { staff: { name: string; role: string }; logout: () => Promise<void> }) {
  const t = useT();
  return (
    <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-line bg-ivory/90 px-4 backdrop-blur sm:px-6 lg:px-10">
      <button type="button" className="a-btn-ghost h-9 px-3 lg:hidden" onClick={() => window.dispatchEvent(new Event("admin-nav-toggle"))} aria-label={t("Меню")}>
        <svg viewBox="0 0 24 24" className="size-5" aria-hidden>
          <path {...p} d="M4 7h16M4 12h16M4 17h16" />
        </svg>
      </button>
      <span className="min-w-0 truncate font-display text-base tracking-[0.18em] sm:text-lg sm:tracking-[0.24em] lg:hidden">NADISOSMAN</span>
      <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-5">
        <LangSwitch />
        <a href="/ru" target="_blank" rel="noopener" className="hidden text-[12px] uppercase tracking-[0.16em] text-ink-soft underline-offset-4 hover:text-ink hover:underline sm:inline">
          {t("Сайт")} ↗
        </a>
        <div className="hidden text-right leading-tight md:block">
          <p className="text-[13px] font-medium">{staff.name}</p>
          <p className="text-[10px] uppercase tracking-[0.18em] text-muted">{t(staff.role)}</p>
        </div>
        <form action={logout}>
          <button className="a-btn-ghost h-9 px-2.5 text-[11px] sm:px-3" aria-label={t("Выйти")}>
            <svg viewBox="0 0 24 24" className="size-4 sm:hidden" aria-hidden>
              <path {...p} d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10" />
            </svg>
            <span className="hidden sm:inline">{t("Выйти")}</span>
          </button>
        </form>
      </div>
    </header>
  );
}
