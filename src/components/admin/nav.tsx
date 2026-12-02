"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

const ITEMS: { href: string; label: string; perm: string }[] = [
  { href: "/admin", label: "Dashboard", perm: "dashboard.view" },
  { href: "/admin/orders", label: "Заказы", perm: "orders.view" },
  { href: "/admin/payments", label: "Платежи", perm: "payments.view" },
  { href: "/admin/products", label: "Товары", perm: "products.view" },
  { href: "/admin/photos", label: "Фотостудия", perm: "products.edit" },
  { href: "/admin/categories", label: "Категории", perm: "categories.edit" },
  { href: "/admin/inventory", label: "Склад", perm: "inventory.view" },
  { href: "/admin/customers", label: "Клиенты (CRM)", perm: "customers.view" },
  { href: "/admin/discounts", label: "Скидки", perm: "discounts.edit" },
  { href: "/admin/promos", label: "Промокоды", perm: "promos.edit" },
  { href: "/admin/loyalty", label: "Лояльность", perm: "loyalty.edit" },
  { href: "/admin/marketing", label: "Маркетинг", perm: "marketing.edit" },
  { href: "/admin/banners", label: "Баннеры", perm: "banners.edit" },
  { href: "/admin/content", label: "Контент", perm: "content.edit" },
  { href: "/admin/analytics", label: "Аналитика", perm: "analytics.view" },
  { href: "/admin/shipping", label: "Доставка", perm: "shipping.edit" },
  { href: "/admin/settings", label: "Настройки", perm: "settings.edit" },
  { href: "/admin/staff", label: "Сотрудники и роли", perm: "staff.edit" },
  { href: "/admin/audit", label: "Журнал действий", perm: "audit.view" },
];

export function AdminNav({ permissions, staff, logout }: { permissions: string[]; staff: { name: string; role: string }; logout: () => Promise<void> }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const items = ITEMS.filter((i) => permissions.includes(i.perm));
  return (
    <>
      <div className="flex h-14 items-center justify-between border-b border-line bg-paper px-4 lg:hidden">
        <span className="font-display text-xl tracking-[0.2em]">NADISOSMAN</span>
        <button className="a-btn-ghost" onClick={() => setOpen((v) => !v)} aria-expanded={open}>Меню</button>
      </div>
      <aside className={`${open ? "block" : "hidden"} border-r border-line bg-paper lg:sticky lg:top-0 lg:block lg:h-dvh lg:overflow-y-auto`}>
        <div className="hidden px-5 pb-4 pt-6 lg:block">
          <p className="font-display text-xl tracking-[0.2em]">NADISOSMAN</p>
          <p className="text-[10px] uppercase tracking-[0.2em] text-muted">Admin</p>
        </div>
        <nav className="px-2 pb-4" onClick={() => setOpen(false)}>
          {items.map((i) => {
            const active = i.href === "/admin" ? pathname === "/admin" : pathname.startsWith(i.href);
            return (
              <Link key={i.href} href={i.href} className={`block rounded-md px-3 py-2 text-sm ${active ? "bg-ink text-ivory" : "hover:bg-milk"}`}>
                {i.label}
              </Link>
            );
          })}
        </nav>
        <div className="border-t border-line px-5 py-4 text-sm">
          <p className="font-medium">{staff.name}</p>
          <p className="text-xs text-muted">{staff.role}</p>
          <div className="mt-3 flex gap-2">
            <a href="/ru" target="_blank" className="a-btn-ghost h-8 px-3 text-xs">Сайт ↗</a>
            <form action={logout}><button className="a-btn-ghost h-8 px-3 text-xs">Выйти</button></form>
          </div>
        </div>
      </aside>
    </>
  );
}
