import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaffPage } from "@/server/auth/staff";
import { prisma } from "@/server/db";
import { hasPermission } from "@/server/permissions";
import { getAdminLang, adminTitle } from "@/server/admin-lang";
import { makeT, tk } from "@/lib/admin-i18n";
import { formatDate, formatMoney } from "@/lib/format";
import { PageTitle, StatusBadge, Empty, Field, Stats } from "@/components/admin/parts";
import { ActionForm } from "@/components/admin/ui";
import { addInteraction, adjustBonus, updateCustomer } from "../actions";

export const generateMetadata = adminTitle("Клиент");
const TYPE = { NOTE: tk("Заметка"), CALL: tk("Звонок"), TELEGRAM: "Telegram", EMAIL: "Email", SYSTEM: tk("Система") } as const;
const LT = { EARN: tk("Начисление"), REDEEM: tk("Списание в заказе"), REVERSE: tk("Отмена"), ADJUST: tk("Ручная корректировка") } as const;

export default async function CustomerAdmin({ params }: PageProps<"/admin/customers/[id]">) {
  const staff = await requireStaffPage("customers.view");
  const lang = await getAdminLang();
  const t = makeT(lang);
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
  const row = (label: string, value: React.ReactNode) => (
    <div className="flex justify-between gap-4 border-b border-line py-2 last:border-b-0"><dt className="text-muted">{label}</dt><dd className="text-right">{value}</dd></div>
  );
  return (
    <>
      <PageTitle eyebrow={t("Клиенты (CRM)")} title={`${c.firstName} ${c.lastName}`} subtitle={`${c.passwordHash ? t("Аккаунт") : t("Гость")} · ${t("клиент с {date}", { date: formatDate(c.createdAt, lang) })}`}>
        <Link href="/admin/customers" className="a-btn-ghost">← {t("К списку")}</Link>
      </PageTitle>
      <Stats
        items={[
          { label: t("Заказов"), value: c.orders.length },
          { label: t("Оплачено заказов"), value: paid.length },
          { label: t("Сумма покупок"), value: formatMoney(ltv, lang) },
          { label: t("Средний чек"), value: formatMoney(paid.length ? Math.round(ltv / paid.length) : 0, lang) },
          { label: t("Бонусы"), value: c.bonusBalance },
        ]}
      />
      <div className="grid gap-6 xl:grid-cols-[1fr_1.3fr]">
        <div className="space-y-6">
          <section className="a-card text-sm">
            <h2 className="a-h2 mb-3">{t("Контакты")}</h2>
            <dl>
              {row(t("Телефон"), c.phone ? <a href={`tel:${c.phone}`} className="underline-offset-4 hover:underline">{c.phone}</a> : "—")}
              {row("Email", c.email ?? "—")}
              {row(t("Язык"), c.locale.toUpperCase())}
              {row(t("Telegram-бот"), c.telegramChatId ? t("подключён") : t("не подключён"))}
              {row(t("Рассылка"), c.marketingConsent ? `${t("согласие")} ${c.consentAt ? formatDate(c.consentAt, lang) : ""}` : t("нет согласия"))}
              {row(t("В избранном"), c._count.wishlist)}
            </dl>
            {c.addresses.length > 0 && (
              <div className="mt-4">
                <p className="a-label">{t("Адреса")}</p>
                {c.addresses.map((a) => <p key={a.id} className="text-muted">{[a.country, a.region, a.city, a.street, a.house, a.apartment].filter(Boolean).join(", ")}</p>)}
              </div>
            )}
          </section>
          {canEdit && (
            <ActionForm action={updateCustomer} submit={t("Сохранить")} className="a-card space-y-4">
              <h2 className="a-h2">{t("Заметки и теги")}</h2>
              <input type="hidden" name="id" value={c.id} />
              <Field label={t("Теги (через запятую)")} name="tags" defaultValue={c.tags.join(", ")} placeholder={t("vip, опт")} />
              <Field label={t("Заметки менеджера")} name="notes" textarea defaultValue={c.notes} />
            </ActionForm>
          )}
          <section className="a-card">
            <h2 className="a-h2 mb-4">{t("Бонусы")}</h2>
            {canBonus && (
              <ActionForm action={adjustBonus} submit={t("Применить")} resetOnSuccess className="mb-5 grid gap-2 sm:grid-cols-[140px_1fr]">
                <input type="hidden" name="id" value={c.id} />
                <input name="amount" type="number" required placeholder="+500 / −200" className="a-input" aria-label={t("Сумма")} />
                <input name="note" required placeholder={t("Причина")} className="a-input" aria-label={t("Причина")} />
              </ActionForm>
            )}
            {c.loyalty.length ? (
              <table className="a-table">
                <tbody>
                  {c.loyalty.map((l) => (
                    <tr key={l.id}>
                      <td className="whitespace-nowrap text-muted">{formatDate(l.createdAt, lang)}</td>
                      <td>{t(LT[l.type])}{l.order ? ` · ${l.order.number}` : ""}<span className="block text-xs text-muted">{l.note ? t(l.note) : ""}</span></td>
                      <td className={`text-right tabular-nums ${l.amount > 0 ? "text-ok" : "text-sale"}`}>{l.amount > 0 ? "+" : ""}{l.amount}</td>
                      <td className="text-right tabular-nums text-muted">{l.balanceAfter}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : <p className="text-sm text-muted">{t("Операций нет.")}</p>}
          </section>
        </div>
        <div className="space-y-6">
          <section className="a-card overflow-x-auto">
            <h2 className="a-h2 mb-4">{t("Заказы")}</h2>
            {c.orders.length ? (
              <table className="a-table">
                <tbody>
                  {c.orders.map((o) => (
                    <tr key={o.id}>
                      <td><Link href={`/admin/orders/${o.id}`} className="font-medium underline-offset-4 hover:underline">{o.number}</Link></td>
                      <td className="whitespace-nowrap text-muted">{formatDate(o.createdAt, lang)}</td>
                      <td><StatusBadge status={o.status} /></td>
                      <td className="whitespace-nowrap text-right tabular-nums">{formatMoney(o.total, lang)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : <Empty text={t("Заказов нет.")} />}
          </section>
          <section className="a-card">
            <h2 className="a-h2 mb-4">{t("История общения")}</h2>
            {canEdit && (
              <ActionForm action={addInteraction} submit={t("Добавить")} resetOnSuccess className="mb-6 space-y-2">
                <input type="hidden" name="id" value={c.id} />
                <select name="type" className="a-input w-48" aria-label={t("Тип")}>
                  {(["NOTE", "CALL", "TELEGRAM", "EMAIL"] as const).map((k) => <option key={k} value={k}>{t(TYPE[k])}</option>)}
                </select>
                <textarea name="content" required rows={3} className="a-textarea" placeholder={t("Что обсудили")} aria-label={t("Содержание")} />
              </ActionForm>
            )}
            {c.interactions.length ? (
              <ul className="space-y-4">
                {c.interactions.map((x) => (
                  <li key={x.id} className="border-l border-sand-dark pl-4 text-sm">
                    <p className="text-xs text-muted">{formatDate(x.createdAt, lang, true)} · {t(TYPE[x.type])} · {x.staff?.name ?? t("система")}</p>
                    <p className="mt-1 whitespace-pre-line">{x.content}</p>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-muted">{t("Записей нет.")}</p>}
          </section>
        </div>
      </div>
    </>
  );
}
