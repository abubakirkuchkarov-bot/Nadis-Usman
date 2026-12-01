import Link from "next/link";
import { requireStaffPage } from "@/server/auth/staff";
import { prisma } from "@/server/db";
import { getSetting } from "@/server/settings";
import { formatDate } from "@/lib/format";
import { PageTitle, Field, Check, Empty } from "@/components/admin/parts";
import { ActionForm } from "@/components/admin/ui";
import { saveLoyalty } from "./actions";

export const metadata = { title: "Лояльность" };
const LT = { EARN: "Начисление", REDEEM: "Списание", REVERSE: "Отмена", ADJUST: "Корректировка" } as const;

export default async function LoyaltyAdmin() {
  await requireStaffPage("loyalty.edit");
  const [enabled, earn, maxRedeem, tx, outstanding, top] = await Promise.all([
    getSetting("loyalty.enabled"), getSetting("loyalty.earnPercent"), getSetting("loyalty.maxRedeemPercent"),
    prisma.loyaltyTransaction.findMany({ orderBy: { createdAt: "desc" }, take: 50, include: { customer: { select: { id: true, firstName: true, lastName: true } }, order: { select: { number: true } }, staff: { select: { name: true } } } }),
    prisma.customer.aggregate({ _sum: { bonusBalance: true }, where: { bonusBalance: { gt: 0 } }, _count: true }),
    prisma.customer.findMany({ where: { bonusBalance: { gt: 0 } }, orderBy: { bonusBalance: "desc" }, take: 10 }),
  ]);
  return (
    <>
      <PageTitle title="Программа лояльности" subtitle={`1 бонус = 1 сум. На счетах клиентов: ${outstanding._sum.bonusBalance ?? 0} бонусов (${outstanding._count} клиентов).`} />
      <ActionForm action={saveLoyalty} submit="Сохранить" className="a-card mb-6">
        <div className="grid gap-3 md:grid-cols-3">
          <div className="flex items-end pb-2"><Check label="Программа включена" name="enabled" defaultChecked={enabled} /></div>
          <Field label="Начисление, % от оплаченного товара" name="earnPercent" type="number" min={0} defaultValue={earn} />
          <Field label="Можно оплатить бонусами до, % заказа" name="maxRedeemPercent" type="number" min={0} defaultValue={maxRedeem} />
        </div>
        <p className="mt-3 text-xs text-muted">Бонусы начисляются после статуса «Доставлен» и только на заказы из аккаунта клиента. При отмене/возврате начисления и списания откатываются автоматически. Ручная корректировка — в карточке клиента.</p>
      </ActionForm>
      <div className="grid gap-6 xl:grid-cols-[1fr_2fr]">
        <section className="a-card">
          <h2 className="mb-3 text-sm font-semibold">Больше всего бонусов</h2>
          {top.length ? top.map((c) => (
            <p key={c.id} className="flex justify-between border-t border-line py-2 text-sm"><Link href={`/admin/customers/${c.id}`} className="hover:underline">{c.firstName} {c.lastName}</Link><span className="tabular-nums">{c.bonusBalance}</span></p>
          )) : <p className="text-sm text-muted">Пока нет.</p>}
        </section>
        <section className="a-card overflow-x-auto">
          <h2 className="mb-3 text-sm font-semibold">Последние операции</h2>
          {tx.length ? (
            <table className="a-table">
              <tbody>
                {tx.map((t) => (
                  <tr key={t.id}>
                    <td className="text-muted">{formatDate(t.createdAt, "ru", true)}</td>
                    <td><Link href={`/admin/customers/${t.customer.id}`} className="hover:underline">{t.customer.firstName} {t.customer.lastName}</Link></td>
                    <td>{LT[t.type]}{t.order ? ` · ${t.order.number}` : ""}{t.staff ? ` · ${t.staff.name}` : ""}<span className="block text-xs text-muted">{t.note}</span></td>
                    <td className={`text-right tabular-nums ${t.amount > 0 ? "text-ok" : "text-sale"}`}>{t.amount > 0 ? "+" : ""}{t.amount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <Empty text="Операций пока нет." />}
        </section>
      </div>
    </>
  );
}
