import Link from "next/link";
import { requireStaffPage } from "@/server/auth/staff";
import { prisma } from "@/server/db";
import { getAdminLang, adminTitle } from "@/server/admin-lang";
import { makeT } from "@/lib/admin-i18n";
import { formatDate, formatMoney } from "@/lib/format";
import { PageTitle, StatusBadge, Empty, Pager, Tabs, SearchBar } from "@/components/admin/parts";
import { ORDER_STATUSES } from "@/lib/order-status";
import { getDictionary } from "@/lib/i18n";
import { normalizePhone } from "@/lib/phone";
import type { Prisma } from "@/generated/prisma/client";
import type { OrderStatus } from "@/generated/prisma/enums";

export const generateMetadata = adminTitle("Заказы");
const PER = 30;
/** Virtual filter: paid orders that still have to be packed or shipped. */
const TO_SHIP: OrderStatus[] = ["PAYMENT_CONFIRMED", "PROCESSING", "PACKED"];

export default async function OrdersAdmin({ searchParams }: PageProps<"/admin/orders">) {
  await requireStaffPage("orders.view");
  const lang = await getAdminLang();
  const t = makeT(lang);
  const sp = await searchParams;
  const status = typeof sp.status === "string" && ((ORDER_STATUSES as readonly string[]).includes(sp.status) || sp.status === "TO_SHIP") ? sp.status : undefined;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const page = Math.max(1, Number(sp.page) || 1);
  const where: Prisma.OrderWhereInput = {};
  if (status === "TO_SHIP") where.status = { in: TO_SHIP };
  else if (status) where.status = status as OrderStatus;
  if (q) {
    const phone = normalizePhone(q);
    where.OR = [
      { number: { contains: q.toUpperCase() } },
      { lastName: { contains: q, mode: "insensitive" } },
      { firstName: { contains: q, mode: "insensitive" } },
      ...(phone ? [{ phone }] : [{ phone: { contains: q.replace(/\D/g, "") || "__" } }]),
      { items: { some: { variantSku: { contains: q.toUpperCase() } } } },
    ];
  }
  const [orders, total, counts] = await Promise.all([
    prisma.order.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * PER, take: PER, include: { _count: { select: { items: true } } } }),
    prisma.order.count({ where }),
    prisma.order.groupBy({ by: ["status"], _count: true }),
  ]);
  const d = getDictionary(lang);
  const countOf = (s: string) => counts.find((c) => c.status === s)?._count ?? 0;
  const all = counts.reduce((n, c) => n + c._count, 0);
  const base = `/admin/orders?${new URLSearchParams({ ...(status ? { status } : {}), ...(q ? { q } : {}) })}`;
  return (
    <>
      <PageTitle eyebrow={t("Продажи")} title={t("Заказы")} subtitle={t("Все заказы магазина. Откройте заказ, чтобы подтвердить оплату, собрать и отправить его.")} />
      <Tabs
        label={t("Фильтр по статусу")}
        items={[
          { href: "/admin/orders", label: t("Все"), count: all, active: !status },
          { href: "/admin/orders?status=TO_SHIP", label: t("К отправке"), count: TO_SHIP.reduce((n, s) => n + countOf(s), 0), active: status === "TO_SHIP" },
          ...ORDER_STATUSES.map((s) => ({ href: `/admin/orders?status=${s}`, label: d.status[s], count: countOf(s), active: status === s })),
        ]}
      />
      <SearchBar action="/admin/orders" q={q} hidden={status ? { status } : {}} placeholder={t("Номер NDS-…, телефон, фамилия или артикул")} button={t("Найти")} />
      {orders.length ? (
        <div className="a-card overflow-x-auto p-0 pt-4">
          <table className="a-table">
            <thead><tr><th>{t("Номер")}</th><th>{t("Дата")}</th><th>{t("Клиент")}</th><th>{t("Телефон")}</th><th>{t("Город")}</th><th>{t("Поз.")}</th><th>{t("Статус")}</th><th className="text-right">{t("Сумма")}</th></tr></thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.id}>
                  <td><Link href={`/admin/orders/${o.id}`} className="font-medium underline-offset-4 hover:underline">{o.number}</Link></td>
                  <td className="whitespace-nowrap text-muted">{formatDate(o.createdAt, lang, true)}</td>
                  <td>{o.firstName} {o.lastName}{o.placedByAccount && <span className="ml-1.5 text-[11px] text-muted">({t("аккаунт")})</span>}</td>
                  <td className="whitespace-nowrap">{o.phone}</td>
                  <td>{o.city}</td>
                  <td className="tabular-nums">{o._count.items}</td>
                  <td><StatusBadge status={o.status} /></td>
                  <td className="whitespace-nowrap text-right tabular-nums">{formatMoney(o.total, lang)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="border-t border-line px-3 py-3 text-xs text-muted">{t("Найдено: {n}", { n: total })}</p>
        </div>
      ) : (
        <Empty text={q || status ? t("По этому фильтру заказов нет.") : t("Заказов пока нет. Они появятся здесь сразу после оформления на сайте.")} />
      )}
      <Pager page={page} pages={Math.ceil(total / PER)} base={base} />
    </>
  );
}
