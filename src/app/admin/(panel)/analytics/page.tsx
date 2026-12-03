import Link from "next/link";
import { requireStaffPage } from "@/server/auth/staff";
import { prisma } from "@/server/db";
import { dashboardStats, salesByDay, statusBreakdown, topProducts, utmReport } from "@/server/analytics";
import { getAdminLang, adminTitle } from "@/server/admin-lang";
import { makeT } from "@/lib/admin-i18n";
import { formatMoney } from "@/lib/format";
import { getDictionary } from "@/lib/i18n";
import { PageTitle, Empty, Stats } from "@/components/admin/parts";

export const generateMetadata = adminTitle("Аналитика");
const daysAgo = (d: number) => new Date(Date.now() - d * 86400_000);

export default async function AnalyticsAdmin({ searchParams }: PageProps<"/admin/analytics">) {
  await requireStaffPage("analytics.view");
  const lang = await getAdminLang();
  const t = makeT(lang);
  const money = (n: number) => formatMoney(n, lang);
  const sp = await searchParams;
  const days = [7, 30, 90, 365].includes(Number(sp.days)) ? Number(sp.days) : 30;
  const since = daysAgo(days);
  const [s, sales, top, statuses, utm, byCategory, newCustomers, repeat] = await Promise.all([
    dashboardStats(days),
    salesByDay(Math.min(days, 90)),
    topProducts(days, 20),
    statusBreakdown(),
    utmReport(days),
    prisma.$queryRaw<{ nameRu: string; nameUz: string; units: bigint; revenue: bigint }[]>`
      SELECT c."nameRu" AS "nameRu", c."nameUz" AS "nameUz", SUM(i."quantity") AS units, SUM(i."lineTotal") AS revenue
      FROM "OrderItem" i JOIN "Order" o ON o."id" = i."orderId" JOIN "Product" p ON p."id" = i."productId" JOIN "Category" c ON c."id" = p."categoryId"
      WHERE o."paidAt" >= ${since} AND o."status" IN ('PAYMENT_CONFIRMED','PROCESSING','PACKED','SHIPPED','DELIVERED')
      GROUP BY c."nameRu", c."nameUz" ORDER BY revenue DESC`,
    prisma.customer.count({ where: { createdAt: { gte: since } } }),
    prisma.$queryRaw<{ n: bigint }[]>`SELECT COUNT(*) AS n FROM (SELECT "phone" FROM "Order" WHERE "status" IN ('PAYMENT_CONFIRMED','PROCESSING','PACKED','SHIPPED','DELIVERED') GROUP BY "phone" HAVING COUNT(*) > 1) t`,
  ]);
  const d = getDictionary(lang);
  const max = Math.max(1, ...sales.map((x) => x.revenue));
  const margin = top.reduce((a, p) => a + (p.cost ? p.revenue - p.cost : 0), 0);
  const conv = s.ordersPeriod ? Math.round((s.paidOrdersPeriod / s.ordersPeriod) * 100) : 0;
  const statusMax = Math.max(1, ...statuses.map((x) => x.count));
  return (
    <>
      <PageTitle eyebrow={t("Продвижение")} title={t("Аналитика")} subtitle={t("Только реальные данные заказов. Посещаемость и воронку смотрите в GA4 / Meta Events Manager.")}>
        <div className="flex" role="group" aria-label={t("Период")}>
          {[7, 30, 90, 365].map((x) => <Link key={x} href={`/admin/analytics?days=${x}`} aria-current={x === days ? "true" : undefined} className="a-btn-ghost -ml-px h-9 px-3 first:ml-0">{t("{n} дн.", { n: x })}</Link>)}
        </div>
      </PageTitle>
      <Stats
        items={[
          { label: t("Выручка"), value: money(s.revenuePeriod), note: t("подтверждённые оплаты") },
          { label: t("Оплаченных заказов"), value: s.paidOrdersPeriod, note: t("из {n} оформленных", { n: s.ordersPeriod }) },
          { label: t("Доля оплаченных"), value: `${conv}%` },
          { label: t("Средний чек"), value: money(s.avgOrder) },
          { label: t("Новых клиентов"), value: newCustomers, note: t("клиентов с 2+ заказами: {n}", { n: Number(repeat[0]?.n ?? 0) }) },
        ]}
      />
      <section className="a-card">
        <h2 className="a-h2 mb-6">{t("Выручка по дням")}</h2>
        {sales.some((x) => x.revenue) ? (
          <div className="flex h-48 items-end gap-[3px] border-b border-line" role="img" aria-label={t("График продаж")}>
            {sales.map((x) => (
              <div key={x.day} className="group relative flex-1" style={{ height: `${Math.max(1.5, (x.revenue / max) * 100)}%` }}>
                <div className={`size-full transition ${x.revenue ? "bg-ink/85 group-hover:bg-ink" : "bg-line"}`} />
                <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 hidden -translate-x-1/2 whitespace-nowrap bg-ink px-2.5 py-1.5 text-xs text-ivory group-hover:block">{x.day}: {money(x.revenue)}</span>
              </div>
            ))}
          </div>
        ) : <Empty text={t("Нет оплат за период.")} />}
      </section>
      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <section className="a-card overflow-x-auto">
          <h2 className="a-h2 mb-4">{t("Товары (оплаченные)")}</h2>
          {top.length ? (
            <table className="a-table">
              <thead><tr><th>{t("Товар")}</th><th>{t("Шт.")}</th><th className="text-right">{t("Выручка")}</th><th className="text-right">{t("Маржа")}</th></tr></thead>
              <tbody>{top.map((p) => <tr key={p.productSku}><td>{p.name}<span className="block text-xs text-muted">{p.productSku}</span></td><td className="tabular-nums">{p.units}</td><td className="whitespace-nowrap text-right tabular-nums">{money(p.revenue)}</td><td className="whitespace-nowrap text-right tabular-nums text-muted">{p.cost ? money(p.revenue - p.cost) : "—"}</td></tr>)}</tbody>
            </table>
          ) : <Empty text={t("Нет продаж.")} />}
          {margin > 0 && <p className="mt-3 text-xs text-muted">{t("Маржа считается по себестоимости, указанной в товаре на момент заказа.")}</p>}
        </section>
        <div className="space-y-6">
          <section className="a-card overflow-x-auto">
            <h2 className="a-h2 mb-4">{t("Категории")}</h2>
            {byCategory.length ? <table className="a-table"><tbody>{byCategory.map((c) => <tr key={c.nameRu}><td>{(lang === "uz" && c.nameUz) || c.nameRu}</td><td className="tabular-nums">{t("{n} шт.", { n: Number(c.units) })}</td><td className="whitespace-nowrap text-right tabular-nums">{money(Number(c.revenue))}</td></tr>)}</tbody></table> : <Empty text={t("Нет продаж.")} />}
          </section>
          <section className="a-card">
            <h2 className="a-h2 mb-4">{t("Заказы по статусам (всё время)")}</h2>
            {statuses.length ? statuses.map((x) => (
              <div key={x.status} className="border-t border-line py-2 text-sm first:border-t-0">
                <p className="flex justify-between"><span>{d.status[x.status]}</span><span className="tabular-nums">{x.count}</span></p>
                <div className="mt-1.5 h-px bg-line"><div className="h-px bg-ink" style={{ width: `${(x.count / statusMax) * 100}%` }} /></div>
              </div>
            )) : <Empty text={t("Заказов нет.")} />}
          </section>
          <section className="a-card overflow-x-auto">
            <h2 className="a-h2 mb-4">{t("Источники (UTM)")}</h2>
            {utm.length ? <table className="a-table"><tbody>{utm.slice(0, 10).map((u, n) => <tr key={n}><td>{u.source ?? t("(прямой)")} {u.campaign ? <span className="text-xs text-muted">/ {u.campaign}</span> : null}</td><td className="tabular-nums" title={t("оплачено / всего")}>{u.paid}/{u.orders}</td><td className="whitespace-nowrap text-right tabular-nums">{money(u.revenue)}</td></tr>)}</tbody></table> : <Empty text={t("Нет данных.")} />}
          </section>
        </div>
      </div>
    </>
  );
}
