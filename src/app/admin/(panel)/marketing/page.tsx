import Link from "next/link";
import { requireStaffPage } from "@/server/auth/staff";
import { prisma } from "@/server/db";
import { utmReport } from "@/server/analytics";
import { botConfigured } from "@/server/telegram/bot";
import { getSetting } from "@/server/settings";
import { siteUrl } from "@/lib/seo";
import { formatDate, formatMoney } from "@/lib/format";
import { PageTitle, Empty } from "@/components/admin/parts";
import { ActionForm, Submit } from "@/components/admin/ui";
import { markAlertContacted, telegramBroadcast } from "./actions";

export const metadata = { title: "Маркетинг" };
const TABS = { carts: "Брошенные корзины", stock: "Ждут поступления", subscribers: "Подписчики", telegram: "Telegram-бот", utm: "UTM / источники", feeds: "Фиды и пиксели" } as const;
type Tab = keyof typeof TABS;
// File downloads (route handlers), not pages — plain <a> is intended.
const EXPORTS = { subscribers: "/api/admin/exports/subscribers", consented: "/api/admin/exports/customers?kind=consent" };
const hoursAgo = (h: number) => new Date(Date.now() - h * 3600_000);

export default async function MarketingAdmin({ searchParams }: PageProps<"/admin/marketing">) {
  await requireStaffPage("marketing.edit");
  const sp = await searchParams;
  const tab: Tab = typeof sp.tab === "string" && sp.tab in TABS ? (sp.tab as Tab) : "carts";
  return (
    <>
      <PageTitle title="Маркетинг" />
      <nav className="mb-6 flex flex-wrap gap-2">
        {(Object.keys(TABS) as Tab[]).map((t) => <Link key={t} href={`/admin/marketing?tab=${t}`} className={t === tab ? "a-btn" : "a-btn-ghost"}>{TABS[t]}</Link>)}
      </nav>
      {tab === "carts" && <Carts />}
      {tab === "stock" && <StockAlerts />}
      {tab === "subscribers" && <Subscribers />}
      {tab === "telegram" && <Telegram />}
      {tab === "utm" && <Utm days={[7, 30, 90].includes(Number(sp.days)) ? Number(sp.days) : 30} />}
      {tab === "feeds" && <Feeds />}
    </>
  );
}

async function Carts() {
  const hours = await getSetting("marketing.abandonedCartHours");
  const carts = await prisma.cart.findMany({
    where: { updatedAt: { lt: hoursAgo(hours), gt: hoursAgo(30 * 24) }, items: { some: {} } },
    orderBy: { updatedAt: "desc" },
    take: 100,
    include: { customer: { select: { id: true, firstName: true, lastName: true, phone: true, telegramChatId: true } }, items: { include: { variant: { include: { product: { select: { nameRu: true, price: true } } } } } } },
  });
  return (
    <section className="a-card overflow-x-auto">
      <p className="mb-3 text-sm text-muted">Корзины с товарами без изменений дольше {hours} ч (последние 30 дней). Контакты видны только у вошедших клиентов — анонимные корзины показываются без контактов. Клиентам с подключённым Telegram-ботом напоминание уходит автоматически (cron).</p>
      {carts.length ? (
        <table className="a-table">
          <thead><tr><th>Обновлена</th><th>Клиент</th><th>Товары</th><th className="text-right">Сумма</th><th>Напоминание</th></tr></thead>
          <tbody>
            {carts.map((c) => (
              <tr key={c.id}>
                <td className="text-muted">{formatDate(c.updatedAt, "ru", true)}</td>
                <td>{c.customer ? <Link href={`/admin/customers/${c.customer.id}`} className="hover:underline">{c.customer.firstName} {c.customer.lastName}<span className="block text-xs text-muted">{c.customer.phone}</span></Link> : <span className="text-muted">аноним</span>}</td>
                <td className="text-xs">{c.items.map((i) => `${i.variant.product.nameRu} (${i.variant.sku}) × ${i.quantity}`).join("; ")}</td>
                <td className="text-right tabular-nums">{formatMoney(c.items.reduce((s, i) => s + (i.variant.priceOverride ?? i.variant.product.price) * i.quantity, 0))}</td>
                <td className="text-xs text-muted">{c.abandonedNotifiedAt ? formatDate(c.abandonedNotifiedAt, "ru", true) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : <Empty text="Брошенных корзин нет." />}
    </section>
  );
}

async function StockAlerts() {
  const alerts = await prisma.stockNotification.findMany({
    where: { notifiedAt: null }, orderBy: { createdAt: "desc" }, take: 200,
    include: { variant: { include: { product: { select: { id: true, nameRu: true } }, color: true, size: true } }, customer: { select: { id: true, firstName: true } } },
  });
  return (
    <section className="a-card overflow-x-auto">
      <p className="mb-3 text-sm text-muted">Покупатели, оставившие контакт «Сообщить о поступлении». Когда остаток станет больше 0, клиенты с Telegram-ботом получат сообщение автоматически, остальным напишите вручную и отметьте.</p>
      {alerts.length ? (
        <table className="a-table">
          <thead><tr><th>Дата</th><th>Вариант</th><th>Остаток</th><th>Контакт</th><th></th></tr></thead>
          <tbody>
            {alerts.map((a) => (
              <tr key={a.id}>
                <td className="text-muted">{formatDate(a.createdAt, "ru")}</td>
                <td><Link href={`/admin/products/${a.variant.product.id}`} className="hover:underline">{a.variant.product.nameRu}</Link><span className="block text-xs text-muted">{a.variant.sku} · {a.variant.color.nameRu} / {a.variant.size.code}</span></td>
                <td className={a.variant.stock > 0 ? "font-medium text-ok" : "text-muted"}>{a.variant.stock}</td>
                <td>{a.contact} <span className="text-xs text-muted">{a.locale.toUpperCase()}{a.customer ? ` · ${a.customer.firstName}` : ""}</span></td>
                <td><ActionForm action={markAlertContacted}><input type="hidden" name="id" value={a.id} /><Submit label="Связались" className="h-8 px-3 text-xs" /></ActionForm></td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : <Empty text="Нет ожидающих подписок." />}
    </section>
  );
}

async function Subscribers() {
  const [count, latest, consented] = await Promise.all([
    prisma.subscriber.count({ where: { unsubscribedAt: null } }),
    prisma.subscriber.findMany({ where: { unsubscribedAt: null }, orderBy: { createdAt: "desc" }, take: 50 }),
    prisma.customer.count({ where: { marketingConsent: true } }),
  ]);
  return (
    <section className="a-card overflow-x-auto">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm">Email-подписчиков: <b>{count}</b> · клиентов с согласием на рассылку: <b>{consented}</b></p>
        <div className="flex gap-2">
          <a href={EXPORTS.subscribers} className="a-btn-ghost">CSV подписчиков</a>
          <a href={EXPORTS.consented} className="a-btn-ghost">CSV клиентов с согласием</a>
        </div>
      </div>
      <p className="mb-3 text-xs text-muted">Email-рассылка не подключена (нет почтового провайдера). Выгрузите CSV и загрузите в ваш сервис рассылок.</p>
      {latest.length ? (
        <table className="a-table"><tbody>{latest.map((s) => <tr key={s.id}><td>{s.email}</td><td className="text-muted">{s.locale.toUpperCase()}</td><td className="text-muted">{formatDate(s.createdAt, "ru")}</td></tr>)}</tbody></table>
      ) : <Empty text="Подписчиков пока нет." />}
    </section>
  );
}

async function Telegram() {
  const configured = botConfigured();
  const [subs, logs] = await Promise.all([
    prisma.telegramSubscriber.groupBy({ by: ["locale"], where: { subscribed: true }, _count: true }),
    prisma.notificationLog.findMany({ where: { channel: "TELEGRAM" }, orderBy: { createdAt: "desc" }, take: 30 }),
  ]);
  const total = subs.reduce((s, x) => s + x._count, 0);
  return (
    <div className="space-y-6">
      <section className="a-card text-sm">
        <p>Статус бота: {configured ? <b className="text-ok">токен задан</b> : <b className="text-sale">не настроен (TELEGRAM_BOT_TOKEN)</b>}</p>
        <p className="mt-1">Подписчиков бота: <b>{total}</b> {subs.map((s) => `${s.locale.toUpperCase()}: ${s._count}`).join(" · ")}</p>
        <p className="mt-1 text-muted">Webhook: <code>{siteUrl()}/api/telegram/webhook</code> — регистрируется командой из docs/DEPLOY.md. Команды бота: /start, /stop, /new, /promo.</p>
      </section>
      <ActionForm action={telegramBroadcast} submit="Отправить рассылку" confirm="Отправить сообщение всем подписчикам бота?" className="a-card space-y-3">
        <h2 className="text-sm font-semibold">Рассылка подписчикам бота</h2>
        <select name="locale" className="a-input w-48" aria-label="Язык"><option value="all">Все языки</option><option value="ru">RU</option><option value="uz">UZ</option><option value="en">EN</option></select>
        <textarea name="text" required rows={5} maxLength={3500} className="a-textarea" placeholder="Текст сообщения" aria-label="Текст" />
        <div className="grid gap-2 md:grid-cols-2">
          <input name="buttonText" placeholder="Текст кнопки (необязательно)" className="a-input" />
          <input name="buttonUrl" placeholder="https://… ссылка кнопки" className="a-input" />
        </div>
        {!configured && <p className="text-xs text-sale">Отправка недоступна, пока бот не настроен.</p>}
      </ActionForm>
      <section className="a-card overflow-x-auto">
        <h2 className="mb-3 text-sm font-semibold">Журнал уведомлений Telegram</h2>
        {logs.length ? (
          <table className="a-table"><tbody>{logs.map((l) => (
            <tr key={l.id}><td className="text-muted">{formatDate(l.createdAt, "ru", true)}</td><td>{l.type}</td><td className="text-xs">{l.target}</td><td className={l.status === "SENT" ? "text-ok" : l.status === "FAILED" ? "text-sale" : "text-muted"}>{l.status}</td><td className="text-xs text-muted">{l.error}</td></tr>
          ))}</tbody></table>
        ) : <Empty text="Записей нет." />}
      </section>
    </div>
  );
}

async function Utm({ days }: { days: number }) {
  const rows = await utmReport(days);
  return (
    <section className="a-card overflow-x-auto">
      <div className="mb-3 flex gap-2">{[7, 30, 90].map((d) => <Link key={d} href={`/admin/marketing?tab=utm&days=${d}`} className={d === days ? "a-btn" : "a-btn-ghost"}>{d} дн.</Link>)}</div>
      <p className="mb-3 text-xs text-muted">UTM-метки сохраняются при первом заходе (cookie на 30 дней) и записываются в заказ. Выручка — только по подтверждённым оплатам.</p>
      {rows.length ? (
        <table className="a-table">
          <thead><tr><th>Source</th><th>Medium</th><th>Campaign</th><th>Заказов</th><th>Оплачено</th><th className="text-right">Выручка</th></tr></thead>
          <tbody>{rows.map((r, n) => <tr key={n}><td>{r.source ?? "(прямой)"}</td><td>{r.medium ?? ""}</td><td>{r.campaign ?? ""}</td><td>{r.orders}</td><td>{r.paid}</td><td className="text-right tabular-nums">{formatMoney(r.revenue)}</td></tr>)}</tbody>
        </table>
      ) : <Empty text="Нет заказов за период." />}
    </section>
  );
}

function Feeds() {
  const base = siteUrl();
  return (
    <section className="a-card space-y-3 text-sm">
      <p><b>Каталог для Meta (Facebook/Instagram Shopping):</b> <code>{base}/api/feeds/meta?locale=ru</code> (также <code>locale=uz</code>, <code>locale=en</code>). Добавьте URL в Commerce Manager → Каталог → Источники данных → Запланированный фид.</p>
      <p><b>Meta Pixel:</b> {process.env.NEXT_PUBLIC_META_PIXEL_ID ? <span className="text-ok">подключён ({process.env.NEXT_PUBLIC_META_PIXEL_ID})</span> : <span className="text-sale">не задан NEXT_PUBLIC_META_PIXEL_ID</span>}</p>
      <p><b>Google Analytics 4:</b> {process.env.NEXT_PUBLIC_GA4_ID ? <span className="text-ok">подключён ({process.env.NEXT_PUBLIC_GA4_ID})</span> : <span className="text-sale">не задан NEXT_PUBLIC_GA4_ID</span>}</p>
      <p className="text-muted">События: PageView, ViewContent, AddToCart, AddToWishlist, InitiateCheckout, Purchase (при оформлении заказа), Search, Lead (подписка). Скрипты загружаются только после согласия посетителя на аналитические cookie.</p>
    </section>
  );
}
