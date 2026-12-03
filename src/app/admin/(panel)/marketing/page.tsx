import Link from "next/link";
import { requireStaffPage } from "@/server/auth/staff";
import { prisma } from "@/server/db";
import { utmReport } from "@/server/analytics";
import { botConfigured } from "@/server/telegram/bot";
import { getSetting } from "@/server/settings";
import { getAdminLang, adminTitle } from "@/server/admin-lang";
import { makeT, tk, type T, type AdminLang } from "@/lib/admin-i18n";
import { siteUrl } from "@/lib/seo";
import { formatDate, formatMoney } from "@/lib/format";
import { PageTitle, Empty, Tabs, Pill, Stats } from "@/components/admin/parts";
import { ActionForm, Submit } from "@/components/admin/ui";
import { markAlertContacted, telegramBroadcast } from "./actions";

export const generateMetadata = adminTitle("Маркетинг");
const TABS = { carts: tk("Брошенные корзины"), stock: tk("Ждут поступления"), subscribers: tk("Подписчики"), telegram: tk("Telegram-бот"), utm: tk("UTM / источники"), feeds: tk("Фиды и пиксели") } as const;
type Tab = keyof typeof TABS;
// File downloads (route handlers), not pages — plain <a> is intended.
const EXPORTS = { subscribers: "/api/admin/exports/subscribers", consented: "/api/admin/exports/customers?kind=consent" };
const hoursAgo = (h: number) => new Date(Date.now() - h * 3600_000);
type Ctx = { t: T; lang: AdminLang };
const nm = (lang: AdminLang, x: { nameRu: string; nameUz: string }) => (lang === "uz" && x.nameUz) || x.nameRu;

function Intro({ children }: { children: React.ReactNode }) {
  return <p className="a-hint mb-5 max-w-3xl">{children}</p>;
}

export default async function MarketingAdmin({ searchParams }: PageProps<"/admin/marketing">) {
  await requireStaffPage("marketing.edit");
  const lang = await getAdminLang();
  const t = makeT(lang);
  const sp = await searchParams;
  const tab: Tab = typeof sp.tab === "string" && sp.tab in TABS ? (sp.tab as Tab) : "carts";
  const ctx = { t, lang };
  return (
    <>
      <PageTitle eyebrow={t("Продвижение")} title={t("Маркетинг")} subtitle={t("Возврат покупателей и каналы продаж: брошенные корзины, листы ожидания, подписчики, Telegram-бот, UTM-метки и рекламные фиды.")} />
      <Tabs label={t("Разделы")} items={(Object.keys(TABS) as Tab[]).map((k) => ({ href: `/admin/marketing?tab=${k}`, label: t(TABS[k]), active: k === tab }))} />
      {tab === "carts" && <Carts {...ctx} />}
      {tab === "stock" && <StockAlerts {...ctx} />}
      {tab === "subscribers" && <Subscribers {...ctx} />}
      {tab === "telegram" && <Telegram {...ctx} />}
      {tab === "utm" && <Utm {...ctx} days={[7, 30, 90].includes(Number(sp.days)) ? Number(sp.days) : 30} />}
      {tab === "feeds" && <Feeds t={t} />}
    </>
  );
}

async function Carts({ t, lang }: Ctx) {
  const hours = await getSetting("marketing.abandonedCartHours");
  const carts = await prisma.cart.findMany({
    where: { updatedAt: { lt: hoursAgo(hours), gt: hoursAgo(30 * 24) }, items: { some: {} } },
    orderBy: { updatedAt: "desc" },
    take: 100,
    include: { customer: { select: { id: true, firstName: true, lastName: true, phone: true, telegramChatId: true } }, items: { include: { variant: { include: { product: { select: { nameRu: true, nameUz: true, price: true } } } } } } },
  });
  return (
    <section className="a-card overflow-x-auto">
      <Intro>{t("Корзины с товарами без изменений дольше {n} ч (последние 30 дней). Контакты видны только у вошедших клиентов — анонимные корзины показываются без контактов. Клиентам с подключённым Telegram-ботом напоминание уходит автоматически.", { n: hours })}</Intro>
      {carts.length ? (
        <table className="a-table">
          <thead><tr><th>{t("Обновлена")}</th><th>{t("Клиент")}</th><th>{t("Товары")}</th><th className="text-right">{t("Сумма")}</th><th>{t("Напоминание")}</th></tr></thead>
          <tbody>
            {carts.map((c) => (
              <tr key={c.id}>
                <td className="whitespace-nowrap text-muted">{formatDate(c.updatedAt, lang, true)}</td>
                <td>{c.customer ? <Link href={`/admin/customers/${c.customer.id}`} className="underline-offset-4 hover:underline">{c.customer.firstName} {c.customer.lastName}<span className="block text-xs text-muted">{c.customer.phone}</span></Link> : <span className="text-muted">{t("аноним")}</span>}</td>
                <td className="text-xs">{c.items.map((i) => `${nm(lang, i.variant.product)} (${i.variant.sku}) × ${i.quantity}`).join("; ")}</td>
                <td className="whitespace-nowrap text-right tabular-nums">{formatMoney(c.items.reduce((s, i) => s + (i.variant.priceOverride ?? i.variant.product.price) * i.quantity, 0), lang)}</td>
                <td className="whitespace-nowrap text-xs text-muted">{c.abandonedNotifiedAt ? formatDate(c.abandonedNotifiedAt, lang, true) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : <Empty text={t("Брошенных корзин нет.")} />}
    </section>
  );
}

async function StockAlerts({ t, lang }: Ctx) {
  const alerts = await prisma.stockNotification.findMany({
    where: { notifiedAt: null }, orderBy: { createdAt: "desc" }, take: 200,
    include: { variant: { include: { product: { select: { id: true, nameRu: true, nameUz: true } }, color: true, size: true } }, customer: { select: { id: true, firstName: true } } },
  });
  return (
    <section className="a-card overflow-x-auto">
      <Intro>{t("Покупатели, оставившие контакт «Сообщить о поступлении». Когда остаток станет больше 0, клиенты с Telegram-ботом получат сообщение автоматически, остальным напишите вручную и отметьте.")}</Intro>
      {alerts.length ? (
        <table className="a-table">
          <thead><tr><th>{t("Дата")}</th><th>{t("Вариант")}</th><th>{t("Остаток")}</th><th>{t("Контакт")}</th><th><span className="sr-only">{t("Действие")}</span></th></tr></thead>
          <tbody>
            {alerts.map((a) => (
              <tr key={a.id}>
                <td className="whitespace-nowrap text-muted">{formatDate(a.createdAt, lang)}</td>
                <td><Link href={`/admin/products/${a.variant.product.id}`} className="underline-offset-4 hover:underline">{nm(lang, a.variant.product)}</Link><span className="block text-xs text-muted">{a.variant.sku} · {nm(lang, a.variant.color)} / {a.variant.size.code}</span></td>
                <td className={a.variant.stock > 0 ? "font-medium text-ok" : "text-muted"}>{a.variant.stock}</td>
                <td>{a.contact} <span className="text-xs text-muted">{a.locale.toUpperCase()}{a.customer ? ` · ${a.customer.firstName}` : ""}</span></td>
                <td><ActionForm action={markAlertContacted}><input type="hidden" name="id" value={a.id} /><Submit label={t("Связались")} className="h-8 px-3" /></ActionForm></td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : <Empty text={t("Нет ожидающих подписок.")} />}
    </section>
  );
}

async function Subscribers({ t, lang }: Ctx) {
  const [count, latest, consented] = await Promise.all([
    prisma.subscriber.count({ where: { unsubscribedAt: null } }),
    prisma.subscriber.findMany({ where: { unsubscribedAt: null }, orderBy: { createdAt: "desc" }, take: 50 }),
    prisma.customer.count({ where: { marketingConsent: true } }),
  ]);
  return (
    <>
      <Stats items={[{ label: t("Email-подписчиков"), value: count }, { label: t("Клиентов с согласием на рассылку"), value: consented }]} />
      <section className="a-card overflow-x-auto">
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
          <p className="a-hint max-w-xl">{t("Email-рассылка не подключена (нет почтового провайдера). Выгрузите CSV и загрузите в ваш сервис рассылок.")}</p>
          <div className="flex flex-wrap gap-2">
            <a href={EXPORTS.subscribers} className="a-btn-ghost">{t("CSV подписчиков")}</a>
            <a href={EXPORTS.consented} className="a-btn-ghost">{t("CSV клиентов с согласием")}</a>
          </div>
        </div>
        {latest.length ? (
          <table className="a-table"><tbody>{latest.map((s) => <tr key={s.id}><td>{s.email}</td><td className="text-muted">{s.locale.toUpperCase()}</td><td className="text-muted">{formatDate(s.createdAt, lang)}</td></tr>)}</tbody></table>
        ) : <Empty text={t("Подписчиков пока нет.")} />}
      </section>
    </>
  );
}

async function Telegram({ t, lang }: Ctx) {
  const configured = botConfigured();
  const [subs, logs] = await Promise.all([
    prisma.telegramSubscriber.groupBy({ by: ["locale"], where: { subscribed: true }, _count: true }),
    prisma.notificationLog.findMany({ where: { channel: "TELEGRAM" }, orderBy: { createdAt: "desc" }, take: 30 }),
  ]);
  const total = subs.reduce((s, x) => s + x._count, 0);
  return (
    <div className="space-y-6">
      <Stats
        items={[
          { label: t("Статус бота"), value: configured ? <span className="text-ok">{t("токен задан")}</span> : <span className="text-sale">{t("не настроен")}</span>, note: configured ? undefined : "TELEGRAM_BOT_TOKEN" },
          { label: t("Подписчиков бота"), value: total, note: subs.map((s) => `${s.locale.toUpperCase()}: ${s._count}`).join(" · ") || undefined },
          { label: t("Команды бота"), value: <span className="text-[15px]">/start /stop /new /promo</span> },
        ]}
      />
      <p className="a-hint -mt-4">{t("Webhook")}: <code className="text-ink-soft">{siteUrl()}/api/telegram/webhook</code> — {t("регистрируется командой из docs/DEPLOY.md.")}</p>
      <ActionForm action={telegramBroadcast} submit={t("Отправить рассылку")} confirm={t("Отправить сообщение всем подписчикам бота?")} className="a-card space-y-4">
        <h2 className="a-h2">{t("Рассылка подписчикам бота")}</h2>
        <label className="block w-56"><span className="a-label">{t("Язык")}</span><select name="locale" className="a-input"><option value="all">{t("Все языки")}</option><option value="ru">RU</option><option value="uz">UZ</option><option value="en">EN</option></select></label>
        <label className="block"><span className="a-label">{t("Текст")}</span><textarea name="text" required rows={5} maxLength={3500} className="a-textarea" placeholder={t("Текст сообщения")} /></label>
        <div className="grid gap-4 md:grid-cols-2">
          <label className="block"><span className="a-label">{t("Текст кнопки (необязательно)")}</span><input name="buttonText" className="a-input" /></label>
          <label className="block"><span className="a-label">{t("Ссылка кнопки")}</span><input name="buttonUrl" placeholder="https://…" className="a-input" /></label>
        </div>
        {!configured && <p className="text-xs text-sale">{t("Отправка недоступна, пока бот не настроен.")}</p>}
      </ActionForm>
      <section className="a-card overflow-x-auto">
        <h2 className="a-h2 mb-4">{t("Журнал уведомлений Telegram")}</h2>
        {logs.length ? (
          <table className="a-table"><tbody>{logs.map((l) => (
            <tr key={l.id}><td className="whitespace-nowrap text-muted">{formatDate(l.createdAt, lang, true)}</td><td>{l.type}</td><td className="text-xs">{l.target}</td><td><Pill tone={l.status === "SENT" ? "ok" : l.status === "FAILED" ? "danger" : "muted"}>{l.status}</Pill></td><td className="text-xs text-muted">{l.error}</td></tr>
          ))}</tbody></table>
        ) : <Empty text={t("Записей нет.")} />}
      </section>
    </div>
  );
}

async function Utm({ t, lang, days }: Ctx & { days: number }) {
  const rows = await utmReport(days);
  return (
    <section className="a-card overflow-x-auto">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="a-hint max-w-2xl">{t("UTM-метки сохраняются при первом заходе (cookie на 30 дней) и записываются в заказ. Выручка — только по подтверждённым оплатам.")}</p>
        <div className="flex" role="group" aria-label={t("Период")}>
          {[7, 30, 90].map((d) => <Link key={d} href={`/admin/marketing?tab=utm&days=${d}`} aria-current={d === days ? "true" : undefined} className="a-btn-ghost -ml-px h-9 px-3 first:ml-0">{t("{n} дн.", { n: d })}</Link>)}
        </div>
      </div>
      {rows.length ? (
        <table className="a-table">
          <thead><tr><th>Source</th><th>Medium</th><th>Campaign</th><th>{t("Заказов")}</th><th>{t("Оплачено")}</th><th className="text-right">{t("Выручка")}</th></tr></thead>
          <tbody>{rows.map((r, n) => <tr key={n}><td>{r.source ?? t("(прямой)")}</td><td>{r.medium ?? ""}</td><td>{r.campaign ?? ""}</td><td className="tabular-nums">{r.orders}</td><td className="tabular-nums">{r.paid}</td><td className="whitespace-nowrap text-right tabular-nums">{formatMoney(r.revenue, lang)}</td></tr>)}</tbody>
        </table>
      ) : <Empty text={t("Нет заказов за период.")} />}
    </section>
  );
}

function Feeds({ t }: { t: T }) {
  const base = siteUrl();
  const pixel = process.env.NEXT_PUBLIC_META_PIXEL_ID;
  const ga = process.env.NEXT_PUBLIC_GA4_ID;
  return (
    <section className="a-card space-y-5 text-sm">
      <div>
        <h3 className="a-label">{t("Каталог для Meta (Facebook/Instagram Shopping)")}</h3>
        <p><code>{base}/api/feeds/meta?locale=ru</code> <span className="text-muted">(locale=uz, locale=en)</span></p>
        <p className="a-hint mt-1">{t("Добавьте URL в Commerce Manager → Каталог → Источники данных → Запланированный фид.")}</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div><h3 className="a-label">Meta Pixel</h3>{pixel ? <Pill tone="ok">{t("подключён")} · {pixel}</Pill> : <Pill tone="danger">{t("не задан")} NEXT_PUBLIC_META_PIXEL_ID</Pill>}</div>
        <div><h3 className="a-label">Google Analytics 4</h3>{ga ? <Pill tone="ok">{t("подключён")} · {ga}</Pill> : <Pill tone="danger">{t("не задан")} NEXT_PUBLIC_GA4_ID</Pill>}</div>
      </div>
      <p className="a-hint">{t("События: PageView, ViewContent, AddToCart, AddToWishlist, InitiateCheckout, Purchase (при оформлении заказа), Search, Lead (подписка). Скрипты загружаются только после согласия посетителя на аналитические cookie.")}</p>
    </section>
  );
}
