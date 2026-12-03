import Link from "next/link";
import { requireStaffPage } from "@/server/auth/staff";
import { prisma } from "@/server/db";
import { getAdminLang, adminTitle } from "@/server/admin-lang";
import { makeT, tk } from "@/lib/admin-i18n";
import { formatDate, formatMoney } from "@/lib/format";
import { PageTitle, StatusBadge, Empty, Pager, Pill, Stats } from "@/components/admin/parts";

export const generateMetadata = adminTitle("Платежи");
const PER = 40;
const PAY_LABEL = { PENDING: tk("Ожидает"), UNDER_REVIEW: tk("Проверяется"), CONFIRMED: tk("Подтверждён"), REJECTED: tk("Отклонён"), REFUNDED: tk("Возврат") } as const;
const PAY_TONE = { PENDING: "warn", UNDER_REVIEW: "info", CONFIRMED: "ok", REJECTED: "muted", REFUNDED: "danger" } as const;

export default async function PaymentsAdmin({ searchParams }: PageProps<"/admin/payments">) {
  await requireStaffPage("payments.view");
  const lang = await getAdminLang();
  const t = makeT(lang);
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const [queue, payments, total, sums] = await Promise.all([
    prisma.order.findMany({ where: { status: { in: ["AWAITING_PAYMENT", "PAYMENT_UNDER_REVIEW"] } }, orderBy: { createdAt: "asc" }, take: 100 }),
    prisma.payment.findMany({ orderBy: { createdAt: "desc" }, skip: (page - 1) * PER, take: PER, include: { order: { select: { id: true, number: true, total: true } }, confirmedBy: { select: { name: true } } } }),
    prisma.payment.count(),
    prisma.payment.groupBy({ by: ["status"], _sum: { amount: true }, _count: true }),
  ]);
  const now = new Date();
  return (
    <>
      <PageTitle
        eyebrow={t("Продажи")}
        title={t("Платежи")}
        subtitle={t("Оплату принимает менеджер в Telegram. Подтвердить её может только сотрудник с правом подтверждения оплат — на странице заказа, после проверки поступления денег.")}
      />
      <Stats
        items={(Object.keys(PAY_LABEL) as (keyof typeof PAY_LABEL)[]).map((s) => {
          const r = sums.find((x) => x.status === s);
          return { label: t(PAY_LABEL[s]), value: r?._count ?? 0, note: formatMoney(r?._sum.amount ?? 0, lang) };
        })}
      />

      <section className="a-card mb-6 overflow-x-auto">
        <div className="mb-4">
          <h2 className="a-h2">{t("Ожидают оплаты")} <span className="text-muted">· {queue.length}</span></h2>
          <p className="a-hint mt-1">{t("Сначала самые старые. Красным — резерв уже истёк, заказ скоро отменится автоматически.")}</p>
        </div>
        {queue.length ? (
          <table className="a-table">
            <thead><tr><th>{t("Заказ")}</th><th>{t("Создан")}</th><th>{t("Клиент")}</th><th>{t("Статус")}</th><th>{t("Резерв до")}</th><th className="text-right">{t("Сумма")}</th></tr></thead>
            <tbody>
              {queue.map((o) => (
                <tr key={o.id}>
                  <td><Link href={`/admin/orders/${o.id}`} className="font-medium underline-offset-4 hover:underline">{o.number}</Link></td>
                  <td className="whitespace-nowrap text-muted">{formatDate(o.createdAt, lang, true)}</td>
                  <td>{o.firstName} {o.lastName}<span className="block text-xs text-muted">{o.phone}</span></td>
                  <td><StatusBadge status={o.status} /></td>
                  <td className={`whitespace-nowrap ${o.reservedUntil && o.reservedUntil < now ? "text-sale" : "text-muted"}`}>{o.reservedUntil ? formatDate(o.reservedUntil, lang, true) : "—"}</td>
                  <td className="whitespace-nowrap text-right tabular-nums">{formatMoney(o.total, lang)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <Empty text={t("Нет заказов, ожидающих оплату.")} />}
      </section>

      <section className="a-card overflow-x-auto">
        <h2 className="a-h2 mb-4">{t("Все платежи")}</h2>
        {payments.length ? (
          <table className="a-table">
            <thead><tr><th>{t("Дата")}</th><th>{t("Заказ")}</th><th>{t("Способ")}</th><th>{t("Статус")}</th><th>{t("Подтвердил(а)")}</th><th>{t("Референс")}</th><th className="text-right">{t("Сумма")}</th></tr></thead>
            <tbody>
              {payments.map((p) => (
                <tr key={p.id}>
                  <td className="whitespace-nowrap text-muted">{formatDate(p.createdAt, lang, true)}</td>
                  <td><Link href={`/admin/orders/${p.order.id}`} className="underline-offset-4 hover:underline">{p.order.number}</Link></td>
                  <td>{p.provider === "TELEGRAM_MANUAL" ? "Telegram" : p.provider}{p.method ? ` · ${p.method}` : ""}</td>
                  <td><Pill tone={PAY_TONE[p.status]}>{t(PAY_LABEL[p.status])}</Pill></td>
                  <td className="text-muted">{p.confirmedBy?.name ?? "—"}{p.confirmedAt ? <span className="block text-xs">{formatDate(p.confirmedAt, lang, true)}</span> : null}</td>
                  <td className="text-xs text-muted">{p.reference ?? ""}</td>
                  <td className={`whitespace-nowrap text-right tabular-nums ${p.amount !== p.order.total && p.status === "CONFIRMED" ? "text-warn" : ""}`} title={p.amount !== p.order.total && p.status === "CONFIRMED" ? t("Сумма отличается от суммы заказа") : undefined}>{formatMoney(p.amount, lang)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <Empty text={t("Платежей пока нет.")} />}
        <Pager page={page} pages={Math.ceil(total / PER)} base="/admin/payments" />
      </section>
    </>
  );
}
