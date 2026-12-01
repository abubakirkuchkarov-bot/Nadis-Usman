import { requireStaffPage } from "@/server/auth/staff";
import { getAllSettings } from "@/server/settings";
import { telegramUsername } from "@/server/telegram/link";
import { botConfigured, ownerChatIds } from "@/server/telegram/bot";
import { storageMode } from "@/server/media/storage";
import { siteUrl } from "@/lib/seo";
import { PageTitle, Field } from "@/components/admin/parts";
import { ActionForm } from "@/components/admin/ui";
import { saveSettings } from "./actions";

export const metadata = { title: "Настройки" };

export default async function SettingsAdmin() {
  await requireStaffPage("settings.edit");
  const s = await getAllSettings();
  const env: [string, string, boolean][] = [
    ["Адрес сайта (APP_URL)", siteUrl(), Boolean(process.env.APP_URL)],
    ["Telegram менеджера для оплаты", `@${telegramUsername()}`, true],
    ["Telegram-бот (TELEGRAM_BOT_TOKEN)", botConfigured() ? "задан" : "не задан", botConfigured()],
    ["Чаты владельцев для уведомлений", ownerChatIds().length ? `${ownerChatIds().length} шт.` : "не заданы", ownerChatIds().length > 0],
    ["Хранилище фото", storageMode() === "s3" ? `S3 (${process.env.S3_BUCKET})` : "локальный диск (только для разработки)", storageMode() === "s3"],
    ["Google Analytics 4", process.env.NEXT_PUBLIC_GA4_ID || "не задан", Boolean(process.env.NEXT_PUBLIC_GA4_ID)],
    ["Meta Pixel", process.env.NEXT_PUBLIC_META_PIXEL_ID || "не задан", Boolean(process.env.NEXT_PUBLIC_META_PIXEL_ID)],
    ["Секрет cron (CRON_SECRET)", process.env.CRON_SECRET ? "задан" : "не задан", Boolean(process.env.CRON_SECRET)],
  ];
  return (
    <>
      <PageTitle title="Настройки" />
      <ActionForm action={saveSettings} submit="Сохранить" className="a-card mb-6 space-y-5">
        <div>
          <h2 className="mb-3 text-sm font-semibold">Контакты магазина (в подвале сайта)</h2>
          <div className="grid gap-3 md:grid-cols-3">
            <Field label="Телефон" name="phone" defaultValue={String(s["store.phone"])} placeholder="+998 90 000 00 00" />
            <Field label="Email" name="email" defaultValue={String(s["store.email"])} />
            <Field label="Instagram" name="instagram" defaultValue={String(s["store.instagram"])} />
          </div>
        </div>
        <div>
          <h2 className="mb-3 text-sm font-semibold">Заказы и загрузки</h2>
          <div className="grid gap-3 md:grid-cols-4">
            <Field label="Резерв товара без оплаты, ч" name="reservationHours" type="number" min={1} defaultValue={Number(s["orders.reservationHours"])} hint="После — заказ отменяется, товар возвращается на склад" />
            <Field label="Макс. штук одного варианта" name="maxQuantityPerItem" type="number" min={1} defaultValue={Number(s["orders.maxQuantityPerItem"])} />
            <Field label="Макс. размер фото, МБ" name="maxFileMb" type="number" min={1} defaultValue={Number(s["uploads.maxFileMb"])} hint="На Vercel фото идут напрямую в S3" />
            <Field label="Корзина «брошена» через, ч" name="abandonedCartHours" type="number" min={1} defaultValue={Number(s["marketing.abandonedCartHours"])} />
          </div>
        </div>
      </ActionForm>
      <section className="a-card">
        <h2 className="mb-1 text-sm font-semibold">Интеграции (переменные окружения)</h2>
        <p className="mb-3 text-xs text-muted">Секреты не хранятся в базе и не показываются здесь. Меняются в настройках хостинга (Vercel → Settings → Environment Variables) — см. docs/DEPLOY.md.</p>
        <table className="a-table"><tbody>{env.map(([k, v, ok]) => <tr key={k}><td>{k}</td><td className={ok ? "text-ok" : "text-warn"}>{v}</td></tr>)}</tbody></table>
      </section>
    </>
  );
}
