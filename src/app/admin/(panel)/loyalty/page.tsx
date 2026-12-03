import Link from "next/link";
import { requireStaffPage } from "@/server/auth/staff";
import { prisma } from "@/server/db";
import { getSetting } from "@/server/settings";
import { getAdminLang, adminTitle } from "@/server/admin-lang";
import { makeT, tk } from "@/lib/admin-i18n";
import { formatDate } from "@/lib/format";
import { PageTitle, Field, Check, Empty, Stats } from "@/components/admin/parts";
import { ActionForm } from "@/components/admin/ui";
import { saveLoyalty } from "./actions";

export const generateMetadata = adminTitle("Лояльность");
const LT = { EARN: tk("Начисление"), REDEEM: tk("Списание"), REVERSE: tk("Отмена"), ADJUST: tk("Корректировка") } as const;

export default async function LoyaltyAdmin() {
  await requireStaffPage("loyalty.edit");
  const lang = await getAdminLang();
  const t = makeT(lang);
  const [enabled, earn, maxRedeem, tx, outstanding, top] = await Promise.all([
    getSetting("loyalty.enabled"), getSetting("loyalty.earnPercent"), getSetting("loyalty.maxRedeemPercent"),
    prisma.loyaltyTransaction.findMany({ orderBy: { createdAt: "desc" }, take: 50, include: { customer: { select: { id: true, firstName: true, lastName: true } }, order: { select: { number: true } }, staff: { select: { name: true } } } }),
    prisma.customer.aggregate({ _sum: { bonusBalance: true }, where: { bonusBalance: { gt: 0 } }, _count: true }),
    prisma.customer.findMany({ where: { bonusBalance: { gt: 0 } }, orderBy: { bonusBalance: "desc" }, take: 10 }),
  ]);
  return (
    <>
      <PageTitle eyebrow={t("Клиенты")} title={t("Программа лояльности")} subtitle={t("1 бонус = 1 сум. Бонусы начисляются за оплаченные покупки и тратятся при следующем заказе.")} />
      <Stats
        items={[
          { label: t("Программа"), value: enabled ? t("включена") : t("выключена") },
          { label: t("Бонусов на счетах"), value: outstanding._sum.bonusBalance ?? 0 },
          { label: t("Клиентов с бонусами"), value: outstanding._count },
        ]}
      />
      <ActionForm action={saveLoyalty} submit={t("Сохранить")} className="a-card mb-6">
        <h2 className="a-h2 mb-5">{t("Правила")}</h2>
        <div className="grid gap-4 md:grid-cols-3">
          <div className="flex items-end pb-2.5"><Check label={t("Программа включена")} name="enabled" defaultChecked={enabled} /></div>
          <Field label={t("Начисление, % от оплаченного товара")} name="earnPercent" type="number" min={0} defaultValue={earn} />
          <Field label={t("Можно оплатить бонусами до, % заказа")} name="maxRedeemPercent" type="number" min={0} defaultValue={maxRedeem} />
        </div>
        <p className="mt-4 border-l-2 border-sand pl-3 text-xs leading-relaxed text-muted">{t("Бонусы начисляются после статуса «Доставлен» и только на заказы из аккаунта клиента. При отмене/возврате начисления и списания откатываются автоматически. Ручная корректировка — в карточке клиента.")}</p>
      </ActionForm>
      <div className="grid gap-6 xl:grid-cols-[1fr_2fr]">
        <section className="a-card">
          <h2 className="a-h2 mb-3">{t("Больше всего бонусов")}</h2>
          {top.length ? top.map((c) => (
            <p key={c.id} className="flex justify-between border-t border-line py-2.5 text-sm first:border-t-0"><Link href={`/admin/customers/${c.id}`} className="underline-offset-4 hover:underline">{c.firstName} {c.lastName}</Link><span className="tabular-nums">{c.bonusBalance}</span></p>
          )) : <p className="text-sm text-muted">{t("Пока нет.")}</p>}
        </section>
        <section className="a-card overflow-x-auto">
          <h2 className="a-h2 mb-4">{t("Последние операции")}</h2>
          {tx.length ? (
            <table className="a-table">
              <tbody>
                {tx.map((x) => (
                  <tr key={x.id}>
                    <td className="whitespace-nowrap text-muted">{formatDate(x.createdAt, lang, true)}</td>
                    <td><Link href={`/admin/customers/${x.customer.id}`} className="underline-offset-4 hover:underline">{x.customer.firstName} {x.customer.lastName}</Link></td>
                    <td>{t(LT[x.type])}{x.order ? ` · ${x.order.number}` : ""}{x.staff ? ` · ${x.staff.name}` : ""}<span className="block text-xs text-muted">{x.note ? t(x.note) : ""}</span></td>
                    <td className={`text-right tabular-nums ${x.amount > 0 ? "text-ok" : "text-sale"}`}>{x.amount > 0 ? "+" : ""}{x.amount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <Empty text={t("Операций пока нет.")} />}
        </section>
      </div>
    </>
  );
}
