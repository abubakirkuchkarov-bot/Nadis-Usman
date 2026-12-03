import Link from "next/link";
import { requireStaffPage } from "@/server/auth/staff";
import { dashboardStats, salesByDay, topProducts } from "@/server/analytics";
import { lowStockVariants } from "@/server/inventory";
import { prisma } from "@/server/db";
import { getAdminLang, adminTitle } from "@/server/admin-lang";
import { makeT } from "@/lib/admin-i18n";
import { formatMoney, formatDate } from "@/lib/format";
import { PageTitle, StatusBadge, Empty } from "@/components/admin/parts";
import { hasPermission } from "@/server/permissions";

export const generateMetadata = adminTitle("Обзор");

type Task = { label: string; hint: string; value: number; href: string; tone: "urgent" | "normal" };

export default async function Dashboard({ searchParams }: PageProps<"/admin">) {
  const staff = await requireStaffPage("dashboard.view");
  const lang = await getAdminLang();
  const t = makeT(lang);
  const sp = await searchParams;
  const days = [7, 30, 90, 365].includes(Number(sp.days)) ? Number(sp.days) : 30;
  const can = (p: Parameters<typeof hasPermission>[1]) => hasPermission(staff.role, p);
  const canOrders = can("orders.view");
  const [s, sales, top, low, recent, toShip, inbox, outOfStock] = await Promise.all([
    dashboardStats(days),
    salesByDay(Math.min(days, 90)),
    topProducts(days, 8),
    can("inventory.view") ? lowStockVariants(2, 10) : Promise.resolve([]),
    canOrders ? prisma.order.findMany({ orderBy: { createdAt: "desc" }, take: 8 }) : Promise.resolve([]),
    can("orders.fulfill") ? prisma.order.count({ where: { status: { in: ["PAYMENT_CONFIRMED", "PROCESSING", "PACKED"] } } }) : Promise.resolve(0),
    can("products.edit") ? prisma.photoInboxItem.count() : Promise.resolve(0),
    can("inventory.view") ? prisma.productVariant.count({ where: { stock: 0, isActive: true, product: { status: "ACTIVE" } } }) : Promise.resolve(0),
  ]);
  const max = Math.max(1, ...sales.map((d) => d.revenue));
  const showMoney = can("payments.view") || can("analytics.view");

  // What needs a person right now, in the order it should be done.
  const tasks = [
    can("payments.confirm") && { label: t("Проверить оплату"), hint: t("Клиент сообщил об оплате — сверьте поступление"), value: s.underReview, href: "/admin/orders?status=PAYMENT_UNDER_REVIEW", tone: "urgent" },
    can("orders.fulfill") && { label: t("Собрать и отправить"), hint: t("Оплаченные заказы ждут упаковки или отправки"), value: toShip, href: "/admin/orders?status=TO_SHIP", tone: "urgent" },
    canOrders && { label: t("Ожидают оплаты"), hint: t("Клиент ещё не оплатил, товар в резерве"), value: s.awaiting, href: "/admin/orders?status=AWAITING_PAYMENT", tone: "normal" },
    can("products.edit") && { label: t("Фото ждут расстановки"), hint: t("Загружены в Фотостудию, но не привязаны к товару"), value: inbox, href: "/admin/photos", tone: "normal" },
    can("inventory.view") && { label: t("Нет в наличии"), hint: t("Активные варианты с нулевым остатком"), value: outOfStock, href: "/admin/inventory?filter=out", tone: "normal" },
  ].filter(Boolean) as Task[];

  const kpis = [
    showMoney && { label: t("Выручка за {n} дн.", { n: days }), value: formatMoney(s.revenuePeriod, lang), note: t("только подтверждённые оплаты") },
    { label: t("Заказов за {n} дн.", { n: days }), value: String(s.ordersPeriod), note: t("новых за 24 ч: {n}", { n: s.newOrders }) },
    showMoney && { label: t("Средний чек"), value: formatMoney(s.avgOrder, lang), note: t("по оплаченным заказам") },
    showMoney && { label: t("Выручка за всё время"), value: formatMoney(s.revenueAll, lang), note: t("подтверждённых платежей за период: {n}", { n: s.confirmedPayments }) },
    { label: t("Отменено за {n} дн.", { n: days }), value: String(s.cancelled), note: t("в том числе по истечении резерва") },
  ].filter(Boolean) as { label: string; value: string; note: string }[];

  return (
    <>
      <PageTitle eyebrow={t("Продажи")} title={t("Обзор")} subtitle={t("Здравствуйте, {name}. Сверху — что требует внимания, ниже — как идут продажи.", { name: staff.name })}>
        <div className="flex" role="group" aria-label={t("Период")}>
          {[7, 30, 90, 365].map((d) => (
            <Link key={d} href={`/admin?days=${d}`} aria-current={d === days ? "true" : undefined} className="a-btn-ghost -ml-px h-9 px-3 first:ml-0">
              {t("{n} дн.", { n: d })}
            </Link>
          ))}
        </div>
      </PageTitle>

      {typeof sp.forbidden === "string" && <p className="mb-6 border border-sale/30 bg-sale/5 px-4 py-3 text-sm text-sale">{t("Недостаточно прав для этого раздела.")}</p>}

      {tasks.length > 0 && (
        <section aria-labelledby="todo">
          <h2 id="todo" className="mb-4 text-[10.5px] uppercase tracking-[0.24em] text-muted">{t("Требует внимания")}</h2>
          <div className="grid gap-px border border-line bg-line sm:grid-cols-2 xl:grid-cols-5">
            {tasks.map((task) => {
              const hot = task.value > 0 && task.tone === "urgent";
              return (
                <Link key={task.href} href={task.href} className="group flex flex-col bg-paper p-5 transition hover:bg-ivory" data-testid="dash-task">
                  <span className="flex items-center gap-2 text-[11px] uppercase tracking-[0.16em] text-ink-soft">
                    {hot && <span className="size-1.5 rounded-full bg-sale" aria-hidden />}
                    {task.label}
                  </span>
                  <span className={`mt-3 font-display text-[44px] font-light leading-none tabular-nums ${task.value === 0 ? "text-line" : "text-ink"}`}>{task.value}</span>
                  <span className="mt-3 text-[12.5px] leading-snug text-muted">{task.value === 0 ? t("Всё сделано") : task.hint}</span>
                  <span className="mt-auto pt-4 text-[11px] uppercase tracking-[0.16em] text-ink opacity-0 transition group-hover:opacity-100">{t("Открыть")} →</span>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      <section className="mt-10" aria-labelledby="kpi">
        <h2 id="kpi" className="mb-4 text-[10.5px] uppercase tracking-[0.24em] text-muted">{t("Показатели")}</h2>
        <div className="grid gap-px border border-line bg-line sm:grid-cols-2 xl:grid-cols-5">
          {kpis.map((k) => (
            <div key={k.label} className="bg-paper p-5">
              <p className="text-[11px] uppercase tracking-[0.16em] text-ink-soft">{k.label}</p>
              <p className="mt-3 text-[26px] font-medium leading-none tabular-nums">{k.value}</p>
              <p className="mt-2 text-[12px] text-muted">{k.note}</p>
            </div>
          ))}
        </div>
      </section>

      {showMoney && (
        <section className="a-card mt-10">
          <div className="mb-6 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="a-h2">{t("Продажи по дням")}</h2>
            <p className="text-xs text-muted">{t("Подтверждённые оплаты, последние {n} дн.", { n: Math.min(days, 90) })}</p>
          </div>
          {sales.some((d) => d.revenue > 0) ? (
            <div className="flex h-48 items-end gap-[3px] border-b border-line" role="img" aria-label={t("График продаж")}>
              {sales.map((d) => (
                <div key={d.day} className="group relative flex-1" style={{ height: `${Math.max(1.5, (d.revenue / max) * 100)}%` }}>
                  <div className={`size-full transition ${d.revenue ? "bg-ink/85 group-hover:bg-ink" : "bg-line"}`} />
                  <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 hidden -translate-x-1/2 whitespace-nowrap bg-ink px-2.5 py-1.5 text-xs text-ivory group-hover:block">
                    {d.day}: {formatMoney(d.revenue, lang)} · {t("{n} зак.", { n: d.orders })}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <Empty text={t("Пока нет подтверждённых оплат за период.")} />
          )}
        </section>
      )}

      <div className="mt-10 grid gap-6 xl:grid-cols-2">
        {canOrders && (
          <section className="a-card overflow-x-auto">
            <div className="mb-4 flex items-baseline justify-between">
              <h2 className="a-h2">{t("Последние заказы")}</h2>
              <Link href="/admin/orders" className="text-[11px] uppercase tracking-[0.16em] text-ink-soft hover:text-ink">{t("Все заказы")} →</Link>
            </div>
            {recent.length ? (
              <table className="a-table">
                <tbody>
                  {recent.map((o) => (
                    <tr key={o.id}>
                      <td><Link className="font-medium underline-offset-4 hover:underline" href={`/admin/orders/${o.id}`}>{o.number}</Link></td>
                      <td className="text-muted">{formatDate(o.createdAt, lang, true)}</td>
                      <td><StatusBadge status={o.status} /></td>
                      <td className="text-right tabular-nums">{formatMoney(o.total, lang)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <Empty text={t("Заказов пока нет.")} />
            )}
          </section>
        )}
        <section className="a-card overflow-x-auto">
          <h2 className="a-h2 mb-4">{t("Популярные товары")}</h2>
          {top.length ? (
            <table className="a-table">
              <thead><tr><th>{t("Товар")}</th><th>{t("Шт.")}</th>{showMoney && <th className="text-right">{t("Выручка")}</th>}</tr></thead>
              <tbody>
                {top.map((p) => (
                  <tr key={p.productSku}>
                    <td>{p.name}<span className="block text-xs text-muted">{p.productSku}</span></td>
                    <td className="tabular-nums">{p.units}</td>
                    {showMoney && <td className="text-right tabular-nums">{formatMoney(p.revenue, lang)}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <Empty text={t("Нет оплаченных продаж за период.")} />
          )}
        </section>
        {low.length > 0 && (
          <section className="a-card overflow-x-auto xl:col-span-2">
            <div className="mb-4 flex items-baseline justify-between">
              <h2 className="a-h2">{t("Заканчиваются на складе")}</h2>
              <Link href="/admin/inventory?filter=low" className="text-[11px] uppercase tracking-[0.16em] text-ink-soft hover:text-ink">{t("Открыть склад")} →</Link>
            </div>
            <table className="a-table">
              <tbody>
                {low.map((v) => (
                  <tr key={v.id}>
                    <td>{v.product.nameRu}</td>
                    <td className="text-muted">{v.sku}</td>
                    <td>{v.color.nameRu} / {v.size.code}</td>
                    <td className={`text-right font-medium tabular-nums ${v.stock === 0 ? "text-sale" : "text-warn"}`}>{t("{n} шт.", { n: v.stock })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}
      </div>
    </>
  );
}
