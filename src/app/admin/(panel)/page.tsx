import Link from "next/link";
import { requireStaffPage } from "@/server/auth/staff";
import { dashboardStats, salesByDay, topProducts } from "@/server/analytics";
import { lowStockVariants } from "@/server/inventory";
import { prisma } from "@/server/db";
import { formatMoney, formatDate } from "@/lib/format";
import { PageTitle, StatusBadge, Empty } from "@/components/admin/parts";
import { hasPermission } from "@/server/permissions";

export const metadata = { title: "Dashboard" };

export default async function Dashboard({ searchParams }: PageProps<"/admin">) {
  const staff = await requireStaffPage("dashboard.view");
  const sp = await searchParams;
  const days = [7, 30, 90, 365].includes(Number(sp.days)) ? Number(sp.days) : 30;
  const canOrders = hasPermission(staff.role, "orders.view");
  const [s, sales, top, low, recent] = await Promise.all([
    dashboardStats(days),
    salesByDay(Math.min(days, 90)),
    topProducts(days, 8),
    hasPermission(staff.role, "inventory.view") ? lowStockVariants(2, 10) : Promise.resolve([]),
    canOrders ? prisma.order.findMany({ orderBy: { createdAt: "desc" }, take: 8 }) : Promise.resolve([]),
  ]);
  const max = Math.max(1, ...sales.map((d) => d.revenue));
  const showMoney = hasPermission(staff.role, "payments.view") || hasPermission(staff.role, "analytics.view");

  const cards = [
    showMoney && { label: "Выручка (всего, подтверждённая)", value: formatMoney(s.revenueAll) },
    showMoney && { label: `Выручка за ${days} дн.`, value: formatMoney(s.revenuePeriod) },
    { label: `Заказов за ${days} дн.`, value: s.ordersPeriod },
    { label: "Новые заказы (24 ч)", value: s.newOrders, href: "/admin/orders" },
    { label: "Ожидают оплаты", value: s.awaiting, href: "/admin/orders?status=AWAITING_PAYMENT" },
    { label: "Оплата проверяется", value: s.underReview, href: "/admin/orders?status=PAYMENT_UNDER_REVIEW" },
    { label: `Подтверждённые платежи (${days} дн.)`, value: s.confirmedPayments, href: "/admin/payments" },
    showMoney && { label: "Средний чек", value: formatMoney(s.avgOrder) },
    { label: `Отменено (${days} дн.)`, value: s.cancelled, href: "/admin/orders?status=CANCELLED" },
  ].filter(Boolean) as { label: string; value: string | number; href?: string }[];

  return (
    <>
      <PageTitle title="Dashboard" subtitle={`Здравствуйте, ${staff.name}. Данные из реальных заказов.`}>
        {[7, 30, 90, 365].map((d) => (
          <Link key={d} href={`/admin?days=${d}`} className={d === days ? "a-btn" : "a-btn-ghost"}>{d} дн.</Link>
        ))}
      </PageTitle>
      {typeof sp.forbidden === "string" && <p className="mb-4 rounded-md bg-sale/10 p-3 text-sm text-sale">Недостаточно прав для раздела ({sp.forbidden}).</p>}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        {cards.map((c) => {
          const inner = (
            <>
              <p className="text-xs text-muted">{c.label}</p>
              <p className="mt-2 text-2xl font-semibold tabular-nums">{c.value}</p>
            </>
          );
          return c.href && canOrders ? <Link key={c.label} href={c.href} className="a-card hover:border-ink">{inner}</Link> : <div key={c.label} className="a-card">{inner}</div>;
        })}
      </div>

      {showMoney && (
        <section className="a-card mt-6">
          <h2 className="mb-4 text-sm font-semibold">Продажи по дням (подтверждённые оплаты)</h2>
          {sales.some((d) => d.revenue > 0) ? (
            <div className="flex h-48 items-end gap-[2px]" role="img" aria-label="График продаж">
              {sales.map((d) => (
                <div key={d.day} className="group relative flex-1" style={{ height: `${Math.max(2, (d.revenue / max) * 100)}%` }}>
                  <div className={`size-full rounded-t-sm ${d.revenue ? "bg-ink" : "bg-line"}`} />
                  <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 whitespace-nowrap rounded bg-ink px-2 py-1 text-xs text-ivory group-hover:block">
                    {d.day}: {formatMoney(d.revenue)} · {d.orders} зак.
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <Empty text="Пока нет подтверждённых оплат за период." />
          )}
        </section>
      )}

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        {canOrders && (
          <section className="a-card overflow-x-auto">
            <h2 className="mb-3 text-sm font-semibold">Последние заказы</h2>
            {recent.length ? (
              <table className="a-table">
                <tbody>
                  {recent.map((o) => (
                    <tr key={o.id}>
                      <td><Link className="font-medium underline-offset-2 hover:underline" href={`/admin/orders/${o.id}`}>{o.number}</Link></td>
                      <td className="text-muted">{formatDate(o.createdAt, "ru", true)}</td>
                      <td><StatusBadge status={o.status} /></td>
                      <td className="text-right tabular-nums">{formatMoney(o.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <Empty text="Заказов пока нет." />
            )}
          </section>
        )}
        <section className="a-card overflow-x-auto">
          <h2 className="mb-3 text-sm font-semibold">Популярные товары ({days} дн., оплаченные)</h2>
          {top.length ? (
            <table className="a-table">
              <thead><tr><th>Товар</th><th>Шт.</th>{showMoney && <th className="text-right">Выручка</th>}</tr></thead>
              <tbody>
                {top.map((t) => (
                  <tr key={t.productSku}>
                    <td>{t.name}<span className="block text-xs text-muted">{t.productSku}</span></td>
                    <td className="tabular-nums">{t.units}</td>
                    {showMoney && <td className="text-right tabular-nums">{formatMoney(t.revenue)}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <Empty text="Нет оплаченных продаж за период." />
          )}
        </section>
        {low.length > 0 && (
          <section className="a-card overflow-x-auto xl:col-span-2">
            <h2 className="mb-3 text-sm font-semibold">Заканчиваются на складе (≤ 2 шт.)</h2>
            <table className="a-table">
              <tbody>
                {low.map((v) => (
                  <tr key={v.id}>
                    <td>{v.product.nameRu}</td>
                    <td className="text-muted">{v.sku}</td>
                    <td>{v.color.nameRu} / {v.size.code}</td>
                    <td className={`text-right font-medium ${v.stock === 0 ? "text-sale" : "text-warn"}`}>{v.stock} шт.</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <Link href="/admin/inventory" className="mt-3 inline-block text-sm underline">Открыть склад →</Link>
          </section>
        )}
      </div>
    </>
  );
}
