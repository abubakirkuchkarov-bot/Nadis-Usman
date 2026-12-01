import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaffPage } from "@/server/auth/staff";
import { prisma } from "@/server/db";
import { hasPermission } from "@/server/permissions";
import { formatDate, formatMoney } from "@/lib/format";
import { PageTitle, StatusBadge, Empty, Field } from "@/components/admin/parts";
import { ActionForm } from "@/components/admin/ui";
import { addInteraction, adjustBonus, updateCustomer } from "../actions";

export const metadata = { title: "Клиент" };
const TYPE = { NOTE: "Заметка", CALL: "Звонок", TELEGRAM: "Telegram", EMAIL: "Email", SYSTEM: "Система" } as const;
const LT = { EARN: "Начисление", REDEEM: "Списание в заказе", REVERSE: "Отмена", ADJUST: "Ручная корректировка" } as const;

export default async function CustomerAdmin({ params }: PageProps<"/admin/customers/[id]">) {
  const staff = await requireStaffPage("customers.view");
  const { id } = await params;
  const c = await prisma.customer.findUnique({
    where: { id },
    include: {
      orders: { orderBy: { createdAt: "desc" }, take: 50 },
      addresses: true,
      interactions: { orderBy: { createdAt: "desc" }, take: 50, include: { staff: { select: { name: true } } } },
      loyalty: { orderBy: { createdAt: "desc" }, take: 30, include: { order: { select: { number: true } } } },
      _count: { select: { wishlist: true } },
    },
  });
  if (!c) notFound();
  const canEdit = hasPermission(staff.role, "customers.edit");
  const canBonus = hasPermission(staff.role, "loyalty.edit");
  const paid = c.orders.filter((o) => ["PAYMENT_CONFIRMED", "PROCESSING", "PACKED", "SHIPPED", "DELIVERED"].includes(o.status));
  const ltv = paid.reduce((s, o) => s + o.total, 0);
  return (
    <>
      <PageTitle title={`${c.firstName} ${c.lastName}`} subtitle={`${c.passwordHash ? "Аккаунт" : "Гость"} · клиент с ${formatDate(c.createdAt, "ru")}`}>
        <Link href="/admin/customers" className="a-btn-ghost">← К списку</Link>
      </PageTitle>
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-5">
        {[["Заказов", c.orders.length], ["Оплачено заказов", paid.length], ["Сумма покупок", formatMoney(ltv)], ["Средний чек", formatMoney(paid.length ? Math.round(ltv / paid.length) : 0)], ["Бонусы", c.bonusBalance]].map(([l, v]) => (
          <div key={String(l)} className="a-card"><p className="text-xs text-muted">{l}</p><p className="mt-1 text-xl font-semibold tabular-nums">{v}</p></div>
        ))}
      </div>
      <div className="grid gap-6 xl:grid-cols-[1fr_1.3fr]">
        <div className="space-y-6">
          <section className="a-card text-sm">
            <h2 className="mb-3 font-semibold">Контакты</h2>
            <p>Телефон: {c.phone ? <a href={`tel:${c.phone}`} className="underline">{c.phone}</a> : "—"}</p>
            <p>Email: {c.email ?? "—"}</p>
            <p>Язык: {c.locale.toUpperCase()}</p>
            <p>Telegram-бот: {c.telegramChatId ? "подключён" : "не подключён"}</p>
            <p>Рассылка: {c.marketingConsent ? `согласие ${c.consentAt ? formatDate(c.consentAt, "ru") : ""}` : "нет согласия"}</p>
            <p>В избранном: {c._count.wishlist}</p>
            {c.addresses.length > 0 && (
              <div className="mt-3">
                <p className="a-label">Адреса</p>
                {c.addresses.map((a) => <p key={a.id} className="text-muted">{[a.country, a.region, a.city, a.street, a.house, a.apartment].filter(Boolean).join(", ")}</p>)}
              </div>
            )}
          </section>
          {canEdit && (
            <ActionForm action={updateCustomer} submit="Сохранить" className="a-card space-y-3">
              <input type="hidden" name="id" value={c.id} />
              <Field label="Теги (через запятую)" name="tags" defaultValue={c.tags.join(", ")} placeholder="vip, опт" />
              <Field label="Заметки менеджера" name="notes" textarea defaultValue={c.notes} />
            </ActionForm>
          )}
          <section className="a-card">
            <h2 className="mb-3 text-sm font-semibold">Бонусы</h2>
            {canBonus && (
              <ActionForm action={adjustBonus} submit="Применить" resetOnSuccess className="mb-4 grid gap-2 sm:grid-cols-[120px_1fr]">
                <input type="hidden" name="id" value={c.id} />
                <input name="amount" type="number" required placeholder="+500 / −200" className="a-input" aria-label="Сумма" />
                <input name="note" required placeholder="Причина" className="a-input" aria-label="Причина" />
              </ActionForm>
            )}
            {c.loyalty.length ? (
              <table className="a-table">
                <tbody>
                  {c.loyalty.map((l) => (
                    <tr key={l.id}>
                      <td className="text-muted">{formatDate(l.createdAt, "ru")}</td>
                      <td>{LT[l.type]}{l.order ? ` · ${l.order.number}` : ""}<span className="block text-xs text-muted">{l.note}</span></td>
                      <td className={`text-right tabular-nums ${l.amount > 0 ? "text-ok" : "text-sale"}`}>{l.amount > 0 ? "+" : ""}{l.amount}</td>
                      <td className="text-right tabular-nums text-muted">{l.balanceAfter}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : <p className="text-sm text-muted">Операций нет.</p>}
          </section>
        </div>
        <div className="space-y-6">
          <section className="a-card overflow-x-auto">
            <h2 className="mb-3 text-sm font-semibold">Заказы</h2>
            {c.orders.length ? (
              <table className="a-table">
                <tbody>
                  {c.orders.map((o) => (
                    <tr key={o.id}>
                      <td><Link href={`/admin/orders/${o.id}`} className="font-medium hover:underline">{o.number}</Link></td>
                      <td className="text-muted">{formatDate(o.createdAt, "ru")}</td>
                      <td><StatusBadge status={o.status} /></td>
                      <td className="text-right tabular-nums">{formatMoney(o.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : <Empty text="Заказов нет." />}
          </section>
          <section className="a-card">
            <h2 className="mb-3 text-sm font-semibold">История общения</h2>
            {canEdit && (
              <ActionForm action={addInteraction} submit="Добавить" resetOnSuccess className="mb-4 space-y-2">
                <input type="hidden" name="id" value={c.id} />
                <select name="type" className="a-input w-40" aria-label="Тип">
                  {(["NOTE", "CALL", "TELEGRAM", "EMAIL"] as const).map((t) => <option key={t} value={t}>{TYPE[t]}</option>)}
                </select>
                <textarea name="content" required rows={3} className="a-textarea" placeholder="Что обсудили" aria-label="Содержание" />
              </ActionForm>
            )}
            {c.interactions.length ? (
              <ul className="space-y-3">
                {c.interactions.map((x) => (
                  <li key={x.id} className="border-l-2 border-line pl-3 text-sm">
                    <p className="text-xs text-muted">{formatDate(x.createdAt, "ru", true)} · {TYPE[x.type]} · {x.staff?.name ?? "система"}</p>
                    <p className="whitespace-pre-line">{x.content}</p>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-muted">Записей нет.</p>}
          </section>
        </div>
      </div>
    </>
  );
}
