import Link from "next/link";
import { requireStaffPage } from "@/server/auth/staff";
import { prisma } from "@/server/db";
import { formatDate, formatMoney } from "@/lib/format";
import { PageTitle, StatusBadge, Empty, Pager } from "@/components/admin/parts";

export const metadata = { title: "Платежи" };
const PER = 40;
const PAY_LABEL = { PENDING: "Ожидает", UNDER_REVIEW: "Проверяется", CONFIRMED: "Подтверждён", REJECTED: "Отклонён", REFUNDED: "Возврат" } as const;

export default async function PaymentsAdmin({ searchParams }: PageProps<"/admin/payments">) {
  await requireStaffPage("payments.view");
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const [queue, payments, total, sums] = await Promise.all([
    prisma.order.findMany({ where: { status: { in: ["AWAITING_PAYMENT", "PAYMENT_UNDER_REVIEW"] } }, orderBy: { createdAt: "asc" }, take: 100 }),
    prisma.payment.findMany({ orderBy: { createdAt: "desc" }, skip: (page - 1) * PER, take: PER, include: { order: { select: { id: true, number: true, total: true } }, confirmedBy: { select: { name: true } } } }),
    prisma.payment.count(),
    prisma.payment.groupBy({ by: ["status"], _sum: { amount: true }, _count: true }),
  ]);
  return (
    <>
      <PageTitle title="Платежи" subtitle="Оплата принимается менеджером в Telegram. Подтвердить оплату может только сотрудник с правом payments.confirm — на странице заказа." />
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-5">
        {(Object.keys(PAY_LABEL) as (keyof typeof PAY_LABEL)[]).map((s) => {
          const r = sums.find((x) => x.status === s);
          return (
            <div key={s} className="a-card">
              <p className="text-xs text-muted">{PAY_LABEL[s]}</p>
              <p className="mt-1 text-xl font-semibold tabular-nums">{r?._count ?? 0}</p>
              <p className="text-xs text-muted tabular-nums">{formatMoney(r?._sum.amount ?? 0)}</p>
            </div>
          );
        })}
      </div>

      <section className="a-card mb-6 overflow-x-auto">
        <h2 className="mb-3 text-sm font-semibold">Ожидают подтверждения оплаты ({queue.length})</h2>
        {queue.length ? (
          <table className="a-table">
            <thead><tr><th>Заказ</th><th>Создан</th><th>Клиент</th><th>Статус</th><th>Резерв до</th><th className="text-right">Сумма</th></tr></thead>
            <tbody>
              {queue.map((o) => (
                <tr key={o.id}>
                  <td><Link href={`/admin/orders/${o.id}`} className="font-medium hover:underline">{o.number}</Link></td>
                  <td className="text-muted">{formatDate(o.createdAt, "ru", true)}</td>
                  <td>{o.firstName} {o.lastName}<span className="block text-xs text-muted">{o.phone}</span></td>
                  <td><StatusBadge status={o.status} /></td>
                  <td className={o.reservedUntil && o.reservedUntil < new Date() ? "text-sale" : "text-muted"}>{o.reservedUntil ? formatDate(o.reservedUntil, "ru", true) : "—"}</td>
                  <td className="text-right tabular-nums">{formatMoney(o.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <Empty text="Нет заказов, ожидающих оплату." />}
      </section>

      <section className="a-card overflow-x-auto">
        <h2 className="mb-3 text-sm font-semibold">Все платежи</h2>
        {payments.length ? (
          <table className="a-table">
            <thead><tr><th>Дата</th><th>Заказ</th><th>Способ</th><th>Статус</th><th>Подтвердил</th><th>Референс</th><th className="text-right">Сумма</th></tr></thead>
            <tbody>
              {payments.map((p) => (
                <tr key={p.id}>
                  <td className="text-muted">{formatDate(p.createdAt, "ru", true)}</td>
                  <td><Link href={`/admin/orders/${p.order.id}`} className="hover:underline">{p.order.number}</Link></td>
                  <td>{p.provider === "TELEGRAM_MANUAL" ? "Telegram" : p.provider}{p.method ? ` · ${p.method}` : ""}</td>
                  <td>{PAY_LABEL[p.status]}</td>
                  <td className="text-muted">{p.confirmedBy?.name ?? "—"}{p.confirmedAt ? <span className="block text-xs">{formatDate(p.confirmedAt, "ru", true)}</span> : null}</td>
                  <td className="text-xs text-muted">{p.reference ?? ""}</td>
                  <td className={`text-right tabular-nums ${p.amount !== p.order.total && p.status === "CONFIRMED" ? "text-warn" : ""}`}>{formatMoney(p.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <Empty text="Платежей пока нет." />}
        <Pager page={page} pages={Math.ceil(total / PER)} base="/admin/payments" />
      </section>
    </>
  );
}
