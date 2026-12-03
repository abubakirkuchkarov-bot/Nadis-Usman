import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaffPage } from "@/server/auth/staff";
import { prisma } from "@/server/db";
import { getAdminLang, adminTitle } from "@/server/admin-lang";
import { makeT } from "@/lib/admin-i18n";
import { formatDate, formatMoney } from "@/lib/format";
import { PageTitle, StatusBadge, Field } from "@/components/admin/parts";
import { ActionForm } from "@/components/admin/ui";
import { TRANSITIONS } from "@/lib/order-status";
import { hasPermission, permissionForStatus } from "@/server/permissions";
import { getDictionary } from "@/lib/i18n";
import { StatusForm } from "./status-form";
import { addOrderNote, updateShipping } from "../actions";
import { telegramChatUrl } from "@/server/telegram/link";

export const generateMetadata = adminTitle("Заказ");

export default async function OrderDetail({ params }: PageProps<"/admin/orders/[id]">) {
  const staff = await requireStaffPage("orders.view");
  const lang = await getAdminLang();
  const t = makeT(lang);
  const { id } = await params;
  const o = await prisma.order.findUnique({
    where: { id },
    include: {
      items: true,
      history: { orderBy: { createdAt: "asc" }, include: { staff: { select: { name: true } } } },
      payments: { orderBy: { createdAt: "asc" }, include: { confirmedBy: { select: { name: true } } } },
      customer: { select: { id: true, firstName: true, lastName: true, bonusBalance: true, _count: { select: { orders: true } } } },
    },
  });
  if (!o) notFound();
  const d = getDictionary(lang);
  const money = (n: number) => formatMoney(n, lang);
  const options = TRANSITIONS[o.status].filter((s) => hasPermission(staff.role, permissionForStatus(s))).map((s) => ({ value: s, label: d.status[s] }));
  const canSeeMoney = hasPermission(staff.role, "payments.view");
  const reserveLeft = o.reservedUntil && o.status === "AWAITING_PAYMENT" ? o.reservedUntil : null;
  const itemName = (i: (typeof o.items)[number]) => (lang === "uz" && i.nameUz) || i.nameRu;
  const colorName = (raw: string) => {
    const parts = raw.split("|");
    return (lang === "uz" ? parts[1] : parts[0]) || parts[0];
  };
  const manager = telegramChatUrl().split("/").pop();
  const subtitle = [
    t("Создан {date}", { date: formatDate(o.createdAt, lang, true) }),
    t("язык клиента: {lang}", { lang: o.locale.toUpperCase() }),
    o.utmSource ? t("источник: {src}", { src: `${o.utmSource}/${o.utmMedium ?? "-"}/${o.utmCampaign ?? "-"}` }) : null,
  ].filter(Boolean).join(" · ");

  return (
    <>
      <PageTitle eyebrow={t("Заказы")} title={t("Заказ {n}", { n: o.number })} subtitle={subtitle}>
        <Link href="/admin/orders" className="a-btn-ghost">← {t("К списку")}</Link>
        <a href={`/${o.locale}/order/${o.publicToken}`} target="_blank" rel="noopener" className="a-btn-ghost">{t("Страница клиента")} ↗</a>
      </PageTitle>

      <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <div className="space-y-6">
          <section className="a-card overflow-x-auto">
            <div className="mb-5 flex flex-wrap items-center gap-3">
              <StatusBadge status={o.status} />
              {reserveLeft && <span className="text-xs text-muted">{t("Резерв до {date} — затем авто-отмена и возврат на склад", { date: formatDate(reserveLeft, lang, true) })}</span>}
            </div>
            <table className="a-table">
              <thead><tr><th>{t("Товар")}</th><th>{t("Артикул")}</th><th>{t("Цвет / размер")}</th><th>{t("Кол-во")}</th><th className="text-right">{t("Цена")}</th><th className="text-right">{t("Сумма")}</th></tr></thead>
              <tbody>
                {o.items.map((i) => (
                  <tr key={i.id}>
                    <td>
                      <span className="flex items-center gap-3">
                        {i.imageUrl && <img src={i.imageUrl} alt="" className="h-14 w-10 object-cover" />}
                        {i.productId ? <Link className="underline-offset-4 hover:underline" href={`/admin/products/${i.productId}`}>{itemName(i)}</Link> : itemName(i)}
                      </span>
                    </td>
                    <td className="text-xs text-muted">{i.variantSku}</td>
                    <td>{colorName(i.colorName)} / {i.sizeName}</td>
                    <td className="tabular-nums">{i.quantity}</td>
                    <td className="whitespace-nowrap text-right tabular-nums">{money(i.unitPrice)}</td>
                    <td className="whitespace-nowrap text-right tabular-nums">{money(i.lineTotal)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <dl className="ml-auto mt-6 max-w-xs space-y-1.5 text-sm">
              <div className="flex justify-between gap-4"><dt className="text-muted">{t("Товары")}</dt><dd className="tabular-nums">{money(o.subtotal)}</dd></div>
              {o.discountTotal > 0 && <div className="flex justify-between gap-4"><dt className="text-muted">{t("Скидка")} {o.promoCodeText && `(${o.promoCodeText})`}</dt><dd className="tabular-nums">−{money(o.discountTotal)}</dd></div>}
              {o.bonusUsed > 0 && <div className="flex justify-between gap-4"><dt className="text-muted">{t("Бонусы")}</dt><dd className="tabular-nums">−{money(o.bonusUsed)}</dd></div>}
              <div className="flex justify-between gap-4"><dt className="text-muted">{t("Доставка")}</dt><dd className="tabular-nums">{money(o.shippingCost)}</dd></div>
              <div className="flex justify-between gap-4 border-t border-line pt-2 font-medium"><dt>{t("Итого к оплате")}</dt><dd className="tabular-nums">{money(o.total)}</dd></div>
            </dl>
          </section>

          <section className="a-card">
            <h2 className="a-h2 mb-1">{t("Изменить статус")}</h2>
            <p className="a-hint mb-5">{t("Доступны только те шаги, которые разрешены для вашей роли.")}</p>
            {options.length ? (
              <StatusForm key={o.status} id={o.id} options={options} total={o.total} paidStatus={["PAYMENT_CONFIRMED", "PROCESSING", "PACKED", "SHIPPED", "DELIVERED"].includes(o.status)} />
            ) : (
              <p className="text-sm text-muted">{t("Нет доступных переходов для вашей роли.")}</p>
            )}
            <p className="mt-5 border-l-2 border-sand pl-3 text-xs leading-relaxed text-muted">
              {t("«Оплата подтверждена» ставится только после проверки фактического поступления денег на счёт/карту. Скриншот от клиента сам по себе не подтверждает оплату.")}
            </p>
          </section>

          <section className="a-card">
            <h2 className="a-h2 mb-4">{t("История статусов")}</h2>
            <ol className="relative space-y-4 border-l border-line pl-5 text-sm">
              {o.history.map((h) => (
                <li key={h.id} className="relative">
                  <span className="absolute -left-[23.5px] top-1.5 size-2 rounded-full border border-ink bg-paper" aria-hidden />
                  <p>{h.fromStatus ? `${d.status[h.fromStatus]} → ` : ""}<b className="font-medium">{d.status[h.toStatus]}</b></p>
                  <p className="text-xs text-muted">{formatDate(h.createdAt, lang, true)} · {h.staff?.name ?? t("система")}</p>
                  {h.note && <p className="mt-1 text-xs text-ink-soft">{h.note}</p>}
                </li>
              ))}
            </ol>
          </section>
        </div>

        <div className="space-y-6">
          <section className="a-card text-sm">
            <h2 className="a-h2 mb-4">{t("Покупатель")}</h2>
            <p className="font-medium">{o.firstName} {o.lastName}</p>
            <p className="mt-1"><a className="underline-offset-4 hover:underline" href={`tel:${o.phone}`}>{o.phone}</a>{o.email && <> · {o.email}</>}</p>
            <a className="mt-2 inline-block text-xs text-ink-soft underline underline-offset-4" href={telegramChatUrl()} target="_blank" rel="noopener">{t("Чат менеджера")} @{manager}</a>
            {o.customer && hasPermission(staff.role, "customers.view") && (
              <p className="mt-3 text-xs text-muted"><Link className="text-ink underline underline-offset-4" href={`/admin/customers/${o.customer.id}`}>{t("Карточка клиента")}</Link> · {t("заказов: {n}", { n: o.customer._count.orders })} · {t("бонусы: {n}", { n: o.customer.bonusBalance })}</p>
            )}
            <h3 className="a-label mt-6">{t("Адрес")}</h3>
            <p className="leading-relaxed text-ink-soft">
              {o.country}, {o.region}, {o.city}{o.district && `, ${o.district}`}<br />
              {o.street}, {t("д.")} {o.house}{o.apartment && `, ${t("кв.")} ${o.apartment}`}{o.postalCode && `, ${o.postalCode}`}<br />
              {o.landmark && <>{t("Ориентир")}: {o.landmark}<br /></>}
              {t("Срок: {min}–{max} дн.", { min: o.etaMinDays ?? "—", max: o.etaMaxDays ?? "—" })}
            </p>
            {o.comment && <><h3 className="a-label mt-6">{t("Комментарий")}</h3><p className="whitespace-pre-line text-ink-soft">{o.comment}</p></>}
          </section>

          <section className="a-card">
            <h2 className="a-h2 mb-4">{t("Доставка")}</h2>
            <ActionForm action={updateShipping} submit={t("Сохранить")}>
              <input type="hidden" name="id" value={o.id} />
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={t("Трек-номер")} name="trackingNumber" defaultValue={o.trackingNumber} />
                <Field label={t("Служба доставки")} name="carrier" defaultValue={o.carrier} />
              </div>
              <p className="mt-2 text-xs text-muted">{t("Статус доставки")}: {o.shippingStatus}</p>
            </ActionForm>
          </section>

          {canSeeMoney && (
            <section className="a-card text-sm">
              <h2 className="a-h2 mb-4">{t("Платежи")}</h2>
              {o.payments.length ? (
                <ul className="space-y-2">
                  {o.payments.map((p) => (
                    <li key={p.id} className="border border-line p-3">
                      <p className="font-medium">{p.status} · {money(p.amount)} · {p.provider}</p>
                      {p.method && <p className="text-muted">{t("Способ")}: {p.method}{p.reference && ` · ref ${p.reference}`}</p>}
                      {p.confirmedBy && <p className="text-muted">{t("Подтвердил(а)")}: {p.confirmedBy.name}, {formatDate(p.confirmedAt!, lang, true)}</p>}
                      {p.note && <p className="text-xs text-ink-soft">{p.note}</p>}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-muted">{t("Платежей пока нет.")}</p>
              )}
            </section>
          )}

          {hasPermission(staff.role, "orders.edit") && o.customerId && (
            <section className="a-card">
              <h2 className="a-h2 mb-4">{t("Заметка в CRM")}</h2>
              <ActionForm action={addOrderNote} submit={t("Добавить")} resetOnSuccess>
                <input type="hidden" name="id" value={o.id} />
                <textarea name="note" required className="a-textarea" placeholder={t("Например: клиент прислал чек, ждём поступления")} />
              </ActionForm>
            </section>
          )}
        </div>
      </div>
    </>
  );
}
