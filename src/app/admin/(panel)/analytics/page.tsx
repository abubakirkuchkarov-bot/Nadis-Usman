import Link from "next/link";
import { requireStaffPage } from "@/server/auth/staff";
import { prisma } from "@/server/db";
import { dashboardStats, salesByDay, statusBreakdown, topProducts, utmReport } from "@/server/analytics";
import { formatMoney } from "@/lib/format";
import { getDictionary } from "@/lib/i18n";
import { PageTitle, Empty } from "@/components/admin/parts";

export const metadata = { title: "Аналитика" };
const daysAgo = (d: number) => new Date(Date.now() - d * 86400_000);

export default async function AnalyticsAdmin({ searchParams }: PageProps<"/admin/analytics">) {
  await requireStaffPage("analytics.view");
  const sp = await searchParams;
  const days = [7, 30, 90, 365].includes(Number(sp.days)) ? Number(sp.days) : 30;
  const since = daysAgo(days);
  const [s, sales, top, statuses, utm, byCategory, newCustomers, repeat] = await Promise.all([
    dashboardStats(days),
    salesByDay(Math.min(days, 90)),
    topProducts(days, 20),
    statusBreakdown(),
    utmReport(days),
    prisma.$queryRaw<{ name: string; units: bigint; revenue: bigint }[]>`
      SELECT c."nameRu" AS name, SUM(i."quantity") AS units, SUM(i."lineTotal") AS revenue
      FROM "OrderItem" i JOIN "Order" o ON o."id" = i."orderId" JOIN "Product" p ON p."id" = i."productId" JOIN "Category" c ON c."id" = p."categoryId"
      WHERE o."paidAt" >= ${since} AND o."status" IN ('PAYMENT_CONFIRMED','PROCESSING','PACKED','SHIPPED','DELIVERED')
      GROUP BY c."nameRu" ORDER BY revenue DESC`,
    prisma.customer.count({ where: { createdAt: { gte: since } } }),
    prisma.$queryRaw<{ n: bigint }[]>`SELECT COUNT(*) AS n FROM (SELECT "phone" FROM "Order" WHERE "status" IN ('PAYMENT_CONFIRMED','PROCESSING','PACKED','SHIPPED','DELIVERED') GROUP BY "phone" HAVING COUNT(*) > 1) t`,
  ]);
  const d = getDictionary("ru");
  const max = Math.max(1, ...sales.map((x) => x.revenue));
  const margin = top.reduce((a, t) => a + (t.cost ? t.revenue - t.cost : 0), 0);
  const conv = s.ordersPeriod ? Math.round((s.paidOrdersPeriod / s.ordersPeriod) * 100) : 0;
  return (
    <>
      <PageTitle title="Аналитика" subtitle="Только реальные данные заказов. Посещаемость и воронку смотрите в GA4 / Meta Events Manager.">
        {[7, 30, 90, 365].map((x) => <Link key={x} href={`/admin/analytics?days=${x}`} className={x === days ? "a-btn" : "a-btn-ghost"}>{x} дн.</Link>)}
      </PageTitle>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
        {[["Выручка", formatMoney(s.revenuePeriod)], ["Оплаченных заказов", s.paidOrdersPeriod], ["Всего заказов", s.ordersPeriod], ["Доля оплаченных", `${conv}%`], ["Средний чек", formatMoney(s.avgOrder)], ["Новых клиентов", newCustomers], ["Клиентов с 2+ заказами", Number(repeat[0]?.n ?? 0)]].map(([l, v]) => (
          <div key={String(l)} className="a-card"><p className="text-xs text-muted">{l}</p><p className="mt-1 text-xl font-semibold tabular-nums">{v}</p></div>
        ))}
      </div>
      <section className="a-card mt-6">
        <h2 className="mb-4 text-sm font-semibold">Выручка по дням</h2>
        {sales.some((x) => x.revenue) ? (
          <div className="flex h-48 items-end gap-[2px]">
            {sales.map((x) => <div key={x.day} title={`${x.day}: ${formatMoney(x.revenue)}`} className={`flex-1 rounded-t-sm ${x.revenue ? "bg-ink" : "bg-line"}`} style={{ height: `${Math.max(2, (x.revenue / max) * 100)}%` }} />)}
          </div>
        ) : <Empty text="Нет оплат за период." />}
      </section>
      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <section className="a-card overflow-x-auto">
          <h2 className="mb-3 text-sm font-semibold">Товары (оплаченные)</h2>
          {top.length ? (
            <table className="a-table">
              <thead><tr><th>Товар</th><th>Шт.</th><th className="text-right">Выручка</th><th className="text-right">Маржа</th></tr></thead>
              <tbody>{top.map((t) => <tr key={t.productSku}><td>{t.name}<span className="block text-xs text-muted">{t.productSku}</span></td><td>{t.units}</td><td className="text-right tabular-nums">{formatMoney(t.revenue)}</td><td className="text-right tabular-nums text-muted">{t.cost ? formatMoney(t.revenue - t.cost) : "—"}</td></tr>)}</tbody>
            </table>
          ) : <Empty text="Нет продаж." />}
          {margin > 0 && <p className="mt-2 text-xs text-muted">Маржа считается по себестоимости, указанной в товаре на момент заказа.</p>}
        </section>
        <div className="space-y-6">
          <section className="a-card overflow-x-auto">
            <h2 className="mb-3 text-sm font-semibold">Категории</h2>
            {byCategory.length ? <table className="a-table"><tbody>{byCategory.map((c) => <tr key={c.name}><td>{c.name}</td><td>{Number(c.units)} шт.</td><td className="text-right tabular-nums">{formatMoney(Number(c.revenue))}</td></tr>)}</tbody></table> : <Empty text="Нет продаж." />}
          </section>
          <section className="a-card">
            <h2 className="mb-3 text-sm font-semibold">Заказы по статусам (всё время)</h2>
            {statuses.length ? statuses.map((x) => <p key={x.status} className="flex justify-between border-t border-line py-1.5 text-sm"><span>{d.status[x.status]}</span><span className="tabular-nums">{x.count}</span></p>) : <Empty text="Заказов нет." />}
          </section>
          <section className="a-card overflow-x-auto">
            <h2 className="mb-3 text-sm font-semibold">Источники (UTM)</h2>
            {utm.length ? <table className="a-table"><tbody>{utm.slice(0, 10).map((u, n) => <tr key={n}><td>{u.source ?? "(прямой)"} {u.campaign ? <span className="text-xs text-muted">/ {u.campaign}</span> : null}</td><td>{u.paid}/{u.orders}</td><td className="text-right tabular-nums">{formatMoney(u.revenue)}</td></tr>)}</tbody></table> : <Empty text="Нет данных." />}
          </section>
        </div>
      </div>
    </>
  );
}
