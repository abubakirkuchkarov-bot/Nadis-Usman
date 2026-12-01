import Link from "next/link";
import { requireStaffPage } from "@/server/auth/staff";
import { prisma } from "@/server/db";
import { formatDate, formatMoney } from "@/lib/format";
import { PageTitle, StatusBadge, Empty, Pager } from "@/components/admin/parts";
import { ORDER_STATUSES } from "@/lib/order-status";
import { getDictionary } from "@/lib/i18n";
import { normalizePhone } from "@/lib/phone";
import type { Prisma } from "@/generated/prisma/client";

export const metadata = { title: "Заказы" };
const PER = 30;

export default async function OrdersAdmin({ searchParams }: PageProps<"/admin/orders">) {
  await requireStaffPage("orders.view");
  const sp = await searchParams;
  const status = typeof sp.status === "string" && (ORDER_STATUSES as readonly string[]).includes(sp.status) ? sp.status : undefined;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const page = Math.max(1, Number(sp.page) || 1);
  const where: Prisma.OrderWhereInput = {};
  if (status) where.status = status as never;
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
  const d = getDictionary("ru");
  const countOf = (s: string) => counts.find((c) => c.status === s)?._count ?? 0;
  const base = `/admin/orders?${new URLSearchParams({ ...(status ? { status } : {}), ...(q ? { q } : {}) })}`;
  return (
    <>
      <PageTitle title="Заказы" subtitle={`Найдено: ${total}`} />
      <div className="mb-4 flex flex-wrap gap-2">
        <Link href="/admin/orders" className={!status ? "a-btn" : "a-btn-ghost"}>Все</Link>
        {ORDER_STATUSES.map((s) => (
          <Link key={s} href={`/admin/orders?status=${s}`} className={status === s ? "a-btn" : "a-btn-ghost"}>
            {d.status[s]} <span className="text-xs opacity-60">{countOf(s)}</span>
          </Link>
        ))}
      </div>
      <form className="mb-4 flex gap-2" action="/admin/orders">
        {status && <input type="hidden" name="status" value={status} />}
        <input name="q" defaultValue={q} placeholder="Номер NDS-…, телефон, фамилия или артикул" className="a-input max-w-md" />
        <button className="a-btn-ghost">Найти</button>
      </form>
      {orders.length ? (
        <div className="a-card overflow-x-auto p-0">
          <table className="a-table">
            <thead><tr><th>Номер</th><th>Дата</th><th>Клиент</th><th>Телефон</th><th>Город</th><th>Поз.</th><th>Статус</th><th className="text-right">Сумма</th></tr></thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.id} className="hover:bg-milk/50">
                  <td><Link href={`/admin/orders/${o.id}`} className="font-medium hover:underline">{o.number}</Link></td>
                  <td className="whitespace-nowrap text-muted">{formatDate(o.createdAt, "ru", true)}</td>
                  <td>{o.firstName} {o.lastName}{o.placedByAccount && <span className="ml-1 text-xs text-muted">(аккаунт)</span>}</td>
                  <td className="whitespace-nowrap">{o.phone}</td>
                  <td>{o.city}</td>
                  <td>{o._count.items}</td>
                  <td><StatusBadge status={o.status} /></td>
                  <td className="whitespace-nowrap text-right tabular-nums">{formatMoney(o.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty text="Заказы не найдены." />
      )}
      <Pager page={page} pages={Math.ceil(total / PER)} base={base} />
    </>
  );
}
