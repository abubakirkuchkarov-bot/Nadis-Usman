import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaffPage } from "@/server/auth/staff";
import { prisma } from "@/server/db";
import { formatDate, formatMoney } from "@/lib/format";
import { PageTitle, StatusBadge, Field } from "@/components/admin/parts";
import { ActionForm } from "@/components/admin/ui";
import { TRANSITIONS } from "@/lib/order-status";
import { hasPermission, permissionForStatus } from "@/server/permissions";
import { getDictionary } from "@/lib/i18n";
import { StatusForm } from "./status-form";
import { addOrderNote, updateShipping } from "../actions";
import { telegramChatUrl } from "@/server/telegram/link";

export const metadata = { title: "Заказ" };

export default async function OrderDetail({ params }: PageProps<"/admin/orders/[id]">) {
  const staff = await requireStaffPage("orders.view");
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
  const d = getDictionary("ru");
  const options = TRANSITIONS[o.status].filter((s) => hasPermission(staff.role, permissionForStatus(s))).map((s) => ({ value: s, label: d.status[s] }));
  const canSeeMoney = hasPermission(staff.role, "payments.view");
  const reserveLeft = o.reservedUntil && o.status === "AWAITING_PAYMENT" ? o.reservedUntil : null;

  return (
    <>
      <PageTitle title={`Заказ ${o.number}`} subtitle={`Создан ${formatDate(o.createdAt, "ru", true)} · язык ${o.locale.toUpperCase()}${o.utmSource ? ` · источник ${o.utmSource}/${o.utmMedium ?? "-"}/${o.utmCampaign ?? "-"}` : ""}`}>
        <Link href="/admin/orders" className="a-btn-ghost">← К списку</Link>
        <a href={`/${o.locale}/order/${o.publicToken}`} target="_blank" className="a-btn-ghost">Страница клиента ↗</a>
      </PageTitle>

      <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <div className="space-y-6">
          <section className="a-card">
            <div className="mb-3 flex items-center gap-3">
              <StatusBadge status={o.status} />
              {reserveLeft && <span className="text-xs text-muted">Резерв до {formatDate(reserveLeft, "ru", true)} — затем авто-отмена и возврат на склад</span>}
            </div>
            <table className="a-table">
              <thead><tr><th>Товар</th><th>Артикул</th><th>Цвет / размер</th><th>Кол-во</th><th className="text-right">Цена</th><th className="text-right">Сумма</th></tr></thead>
              <tbody>
                {o.items.map((i) => (
                  <tr key={i.id}>
                    <td className="flex items-center gap-3">
                      {i.imageUrl && (
                        <img src={i.imageUrl} alt="" className="h-12 w-9 object-cover" />
                      )}
                      {i.productId ? <Link className="hover:underline" href={`/admin/products/${i.productId}`}>{i.nameRu}</Link> : i.nameRu}
                    </td>
                    <td className="text-xs">{i.variantSku}</td>
                    <td>{i.colorName.split("|")[0]} / {i.sizeName}</td>
                    <td>{i.quantity}</td>
                    <td className="text-right tabular-nums">{formatMoney(i.unitPrice)}</td>
                    <td className="text-right tabular-nums">{formatMoney(i.lineTotal)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <dl className="ml-auto mt-4 max-w-xs space-y-1 text-sm">
              <div className="flex justify-between"><dt>Товары</dt><dd>{formatMoney(o.subtotal)}</dd></div>
              {o.discountTotal > 0 && <div className="flex justify-between"><dt>Скидка {o.promoCodeText && `(${o.promoCodeText})`}</dt><dd>−{formatMoney(o.discountTotal)}</dd></div>}
              {o.bonusUsed > 0 && <div className="flex justify-between"><dt>Бонусы</dt><dd>−{formatMoney(o.bonusUsed)}</dd></div>}
              <div className="flex justify-between"><dt>Доставка</dt><dd>{formatMoney(o.shippingCost)}</dd></div>
              <div className="flex justify-between border-t border-line pt-1 font-semibold"><dt>Итого к оплате</dt><dd>{formatMoney(o.total)}</dd></div>
            </dl>
          </section>

          <section className="a-card">
            <h2 className="mb-3 text-sm font-semibold">Изменить статус</h2>
            {options.length ? (
              <StatusForm key={o.status} id={o.id} options={options} total={o.total} paidStatus={["PAYMENT_CONFIRMED", "PROCESSING", "PACKED", "SHIPPED", "DELIVERED"].includes(o.status)} />
            ) : (
              <p className="text-sm text-muted">Нет доступных переходов для вашей роли.</p>
            )}
            <p className="mt-3 text-xs text-muted">
              «Оплата подтверждена» ставится только после проверки фактического поступления денег на счёт/карту. Скриншот от клиента сам по себе не подтверждает оплату.
            </p>
          </section>

          <section className="a-card">
            <h2 className="mb-3 text-sm font-semibold">История статусов</h2>
            <ol className="space-y-2 text-sm">
              {o.history.map((h) => (
                <li key={h.id} className="flex flex-wrap gap-x-3">
                  <span className="text-muted">{formatDate(h.createdAt, "ru", true)}</span>
                  <span>{h.fromStatus ? `${d.status[h.fromStatus]} → ` : ""}<b>{d.status[h.toStatus]}</b></span>
                  <span className="text-muted">{h.staff?.name ?? "система"}</span>
                  {h.note && <span className="w-full text-xs text-ink-soft">{h.note}</span>}
                </li>
              ))}
            </ol>
          </section>
        </div>

        <div className="space-y-6">
          <section className="a-card text-sm">
            <h2 className="mb-3 font-semibold">Покупатель</h2>
            <p>{o.firstName} {o.lastName}</p>
            <p><a className="underline" href={`tel:${o.phone}`}>{o.phone}</a>{o.email && <> · {o.email}</>}</p>
            <a className="mt-1 inline-block text-xs underline" href={telegramChatUrl()} target="_blank">Чат менеджера @{telegramChatUrl().split("/").pop()}</a>
            {o.customer && hasPermission(staff.role, "customers.view") && (
              <p className="mt-2"><Link className="underline" href={`/admin/customers/${o.customer.id}`}>Карточка клиента</Link> · заказов: {o.customer._count.orders} · бонусы: {o.customer.bonusBalance}</p>
            )}
            <h3 className="mb-1 mt-4 font-semibold">Адрес</h3>
            <p className="leading-relaxed text-ink-soft">
              {o.country}, {o.region}, {o.city}{o.district && `, ${o.district}`}<br />
              {o.street}, д. {o.house}{o.apartment && `, кв. ${o.apartment}`}{o.postalCode && `, ${o.postalCode}`}<br />
              {o.landmark && <>Ориентир: {o.landmark}<br /></>}
              Срок: {o.etaMinDays}–{o.etaMaxDays} дн.
            </p>
            {o.comment && <><h3 className="mb-1 mt-4 font-semibold">Комментарий</h3><p className="whitespace-pre-line text-ink-soft">{o.comment}</p></>}
          </section>

          <section className="a-card">
            <h2 className="mb-3 text-sm font-semibold">Доставка</h2>
            <ActionForm action={updateShipping} submit="Сохранить">
              <input type="hidden" name="id" value={o.id} />
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Трек-номер" name="trackingNumber" defaultValue={o.trackingNumber} />
                <Field label="Служба доставки" name="carrier" defaultValue={o.carrier} />
              </div>
              <p className="mt-2 text-xs text-muted">Статус доставки: {o.shippingStatus}</p>
            </ActionForm>
          </section>

          {canSeeMoney && (
            <section className="a-card text-sm">
              <h2 className="mb-3 font-semibold">Платежи</h2>
              <ul className="space-y-2">
                {o.payments.map((p) => (
                  <li key={p.id} className="rounded-md border border-line p-3">
                    <p className="font-medium">{p.status} · {formatMoney(p.amount)} · {p.provider}</p>
                    {p.method && <p className="text-muted">Способ: {p.method}{p.reference && ` · ref ${p.reference}`}</p>}
                    {p.confirmedBy && <p className="text-muted">Подтвердил(а): {p.confirmedBy.name}, {formatDate(p.confirmedAt!, "ru", true)}</p>}
                    {p.note && <p className="text-xs text-ink-soft">{p.note}</p>}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {hasPermission(staff.role, "orders.edit") && o.customerId && (
            <section className="a-card">
              <h2 className="mb-3 text-sm font-semibold">Заметка в CRM</h2>
              <ActionForm action={addOrderNote} submit="Добавить" resetOnSuccess>
                <input type="hidden" name="id" value={o.id} />
                <textarea name="note" required className="a-textarea" placeholder="Например: клиент прислал чек, ждём поступления" />
              </ActionForm>
            </section>
          )}
        </div>
      </div>
    </>
  );
}
