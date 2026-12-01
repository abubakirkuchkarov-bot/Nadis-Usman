import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { isLocale } from "@/lib/i18n/config";
import { getDictionary, colorName, fmt } from "@/lib/i18n";
import { prisma } from "@/server/db";
import { formatDate, formatMoney } from "@/lib/format";
import { telegramPaymentUrl, buildTelegramMessage, telegramUsername } from "@/server/telegram/link";
import { progressStep } from "@/lib/order-status";
import { OrderPayActions } from "@/components/store/order-pay-actions";
import { IconCheck } from "@/components/ui/icons";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function OrderPage({ params, searchParams }: PageProps<"/[locale]/order/[token]">) {
  const { locale, token } = await params;
  if (!isLocale(locale) || token.length < 20) notFound();
  const order = await prisma.order.findUnique({ where: { publicToken: token }, include: { items: true, history: { orderBy: { createdAt: "asc" } } } });
  if (!order) notFound();
  const d = getDictionary(locale);
  const placed = (await searchParams).placed === "1";
  const nameKey = locale === "uz" ? "nameUz" : locale === "en" ? "nameEn" : "nameRu";
  const tgOrder = {
    number: order.number,
    total: order.total,
    locale,
    items: order.items.map((i) => ({ name: i[nameKey] || i.nameRu, color: colorName(i.colorName, locale), size: i.sizeName, sku: i.productSku, quantity: i.quantity })),
  };
  const payable = order.status === "AWAITING_PAYMENT" || order.status === "PAYMENT_UNDER_REVIEW";
  const step = progressStep(order.status);
  const steps = [d.status.AWAITING_PAYMENT, d.status.PAYMENT_CONFIRMED, d.status.PACKED, d.status.SHIPPED, d.status.DELIVERED];

  return (
    <div className="container-x max-w-4xl py-10 sm:py-16">
      <header className="text-center">
        {placed && (
          <div className="mx-auto mb-6 grid size-14 place-items-center rounded-full bg-ink text-ivory">
            <IconCheck className="size-7" />
          </div>
        )}
        <h1 className="font-display text-4xl font-light sm:text-5xl">{placed ? d.success.title : d.success.trackOrder}</h1>
        <dl className="mx-auto mt-8 grid max-w-lg grid-cols-2 border border-line bg-paper text-left">
          <div className="border-r border-line p-5">
            <dt className="eyebrow">{d.success.number}</dt>
            <dd className="mt-1 text-lg font-medium tracking-wide" data-testid="order-number">{order.number}</dd>
          </div>
          <div className="p-5">
            <dt className="eyebrow">{d.success.total}</dt>
            <dd className="mt-1 text-lg font-medium" data-testid="order-total">{formatMoney(order.total, locale)}</dd>
          </div>
        </dl>
        <p className="mt-4 text-sm">
          {d.orders.status}: <b>{d.status[order.status]}</b>
          {order.trackingNumber && <> · {d.orders.tracking}: <b>{order.trackingNumber}</b></>}
        </p>
      </header>

      {payable && (
        <section className="mx-auto mt-10 max-w-lg space-y-6">
          <OrderPayActions
            url={telegramPaymentUrl(tgOrder)}
            message={buildTelegramMessage(tgOrder)}
            label={d.success.payTelegram}
            copyLabel={d.success.copy}
            copiedLabel={d.success.copied}
            purchase={placed ? { orderId: order.number, value: order.total, items: order.items.map((i) => ({ id: i.variantSku, name: i.nameRu, price: i.unitPrice, quantity: i.quantity })) } : null}
          />
          <p className="text-center text-[13px] text-muted">{d.success.notSentNote}</p>
          {order.reservedUntil && order.status === "AWAITING_PAYMENT" && (
            <p className="text-center text-[13px] text-muted">{fmt(d.success.reserved, { date: formatDate(order.reservedUntil, locale, true) })}</p>
          )}
          <div className="card p-6">
            <h2 className="mb-4 text-[13px] font-semibold uppercase tracking-[0.14em]">{d.success.howItWorks}</h2>
            <ol className="space-y-3 text-sm leading-relaxed">
              {[fmt(d.success.step1, { username: telegramUsername() }), d.success.step2, d.success.step3, d.success.step4].map((s, i) => (
                <li key={i} className="flex gap-3">
                  <span className="grid size-6 shrink-0 place-items-center rounded-full border border-ink text-[11px]">{i + 1}</span>
                  <span>{s}</span>
                </li>
              ))}
            </ol>
          </div>
        </section>
      )}

      {step >= 0 && (
        <ol className="mt-12 grid grid-cols-5 gap-1" aria-label={d.orders.status}>
          {steps.map((s, i) => (
            <li key={s} className="text-center">
              <div className={`h-[3px] ${i <= step ? "bg-ink" : "bg-line"}`} />
              <p className={`mt-2 text-[10px] uppercase tracking-[0.08em] sm:text-[11px] ${i <= step ? "text-ink" : "text-muted"}`}>{s}</p>
            </li>
          ))}
        </ol>
      )}

      <section className="mt-12 grid gap-8 md:grid-cols-[1.4fr_1fr]">
        <div>
          <h2 className="mb-4 text-[13px] font-semibold uppercase tracking-[0.14em]">{d.orders.items}</h2>
          <ul className="divide-y divide-line border-y border-line">
            {order.items.map((i) => (
              <li key={i.id} className="flex gap-4 py-4 text-sm">
                <div className="w-16 shrink-0">
                  <div className="aspect-[3/4] bg-milk">
                    {i.imageUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={i.imageUrl} alt="" className="size-full object-cover" />
                    )}
                  </div>
                </div>
                <div className="flex-1">
                  <p>{i[nameKey] || i.nameRu}</p>
                  <p className="text-[12px] text-muted">{colorName(i.colorName, locale)} / {i.sizeName} · {d.common.sku}: {i.variantSku}</p>
                  <p className="text-[12px] text-muted">{i.quantity} × {formatMoney(i.unitPrice, locale)}</p>
                </div>
                <p>{formatMoney(i.lineTotal, locale)}</p>
              </li>
            ))}
          </ul>
          <dl className="mt-4 space-y-1.5 text-sm">
            <div className="flex justify-between"><dt>{d.common.subtotal}</dt><dd>{formatMoney(order.subtotal, locale)}</dd></div>
            {order.discountTotal > 0 && <div className="flex justify-between text-sale"><dt>{d.common.discount} {order.promoCodeText && `(${order.promoCodeText})`}</dt><dd>−{formatMoney(order.discountTotal, locale)}</dd></div>}
            {order.bonusUsed > 0 && <div className="flex justify-between"><dt>{d.common.bonus}</dt><dd>−{formatMoney(order.bonusUsed, locale)}</dd></div>}
            <div className="flex justify-between"><dt>{d.common.shipping}</dt><dd>{order.shippingCost ? formatMoney(order.shippingCost, locale) : d.common.free}</dd></div>
            <div className="flex justify-between border-t border-line pt-2 text-base font-medium"><dt>{d.common.total}</dt><dd>{formatMoney(order.total, locale)}</dd></div>
          </dl>
        </div>
        <div className="space-y-6 text-sm">
          <div>
            <h2 className="mb-3 text-[13px] font-semibold uppercase tracking-[0.14em]">{d.checkout.address}</h2>
            <p className="leading-relaxed text-ink-soft">
              {order.firstName} {order.lastName}<br />
              {[order.street, order.house, order.apartment && `${d.checkout.apartment} ${order.apartment}`].filter(Boolean).join(", ")}<br />
              {[order.district, order.city, order.region, order.country, order.postalCode].filter(Boolean).join(", ")}
              {order.landmark && <><br />{d.checkout.landmark}: {order.landmark}</>}
            </p>
          </div>
          <div>
            <h2 className="mb-3 text-[13px] font-semibold uppercase tracking-[0.14em]">{d.orders.status}</h2>
            <ul className="space-y-2 text-ink-soft">
              {order.history.map((h) => (
                <li key={h.id} className="flex justify-between gap-3">
                  <span>{d.status[h.toStatus]}</span>
                  <span className="text-muted">{formatDate(h.createdAt, locale, true)}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <div className="mt-12 text-center">
        <Link href={`/${locale}`} className="btn-outline">{d.success.continue}</Link>
      </div>
    </div>
  );
}
