import { requireStaffPage } from "@/server/auth/staff";
import { getAllSettings } from "@/server/settings";
import { telegramUsername } from "@/server/telegram/link";
import { botConfigured, ownerChatIds } from "@/server/telegram/bot";
import { storageMode } from "@/server/media/storage";
import { getAdminLang, adminTitle } from "@/server/admin-lang";
import { makeT } from "@/lib/admin-i18n";
import { siteUrl } from "@/lib/seo";
import { readLocation } from "@/lib/store-location";
import { PageTitle, Field, I18nFields, Pill } from "@/components/admin/parts";
import { ActionForm } from "@/components/admin/ui";
import { saveLocation, saveSettings } from "./actions";

export const generateMetadata = adminTitle("Настройки");

export default async function SettingsAdmin() {
  await requireStaffPage("settings.edit");
  const t = makeT(await getAdminLang());
  const s = await getAllSettings();
  const loc = readLocation(s["store.location"]);
  const days = [t("Пн"), t("Вт"), t("Ср"), t("Чт"), t("Пт"), t("Сб"), t("Вс")];
  const env: [string, string, boolean][] = [
    [t("Адрес сайта (APP_URL)"), siteUrl(), Boolean(process.env.APP_URL)],
    [t("Telegram менеджера для оплаты"), `@${telegramUsername()}`, true],
    [t("Telegram-бот (TELEGRAM_BOT_TOKEN)"), botConfigured() ? t("задан") : t("не задан"), botConfigured()],
    [t("Чаты владельцев для уведомлений"), ownerChatIds().length ? t("{n} шт.", { n: ownerChatIds().length }) : t("не заданы"), ownerChatIds().length > 0],
    [t("Хранилище фото"), storageMode() === "s3" ? `S3 (${process.env.S3_BUCKET})` : t("локальный диск (только для разработки)"), storageMode() === "s3"],
    ["Google Analytics 4", process.env.NEXT_PUBLIC_GA4_ID || t("не задан"), Boolean(process.env.NEXT_PUBLIC_GA4_ID)],
    ["Meta Pixel", process.env.NEXT_PUBLIC_META_PIXEL_ID || t("не задан"), Boolean(process.env.NEXT_PUBLIC_META_PIXEL_ID)],
    [t("Секрет cron (CRON_SECRET)"), process.env.CRON_SECRET ? t("задан") : t("не задан"), Boolean(process.env.CRON_SECRET)],
  ];
  return (
    <>
      <PageTitle eyebrow={t("Магазин")} title={t("Настройки")} subtitle={t("Контакты магазина, правила резерва и загрузок. Секреты и ключи здесь не хранятся.")} />
      <ActionForm action={saveSettings} submit={t("Сохранить")} className="a-card mb-6 space-y-8">
        <div>
          <h2 className="a-h2 mb-1">{t("Контакты магазина")}</h2>
          <p className="a-hint mb-4">{t("Показываются в подвале сайта.")}</p>
          <div className="grid gap-4 md:grid-cols-3">
            <Field label={t("Телефон")} name="phone" defaultValue={String(s["store.phone"])} placeholder="+998 90 000 00 00" />
            <Field label="Email" name="email" defaultValue={String(s["store.email"])} />
            <Field label="Instagram" name="instagram" defaultValue={String(s["store.instagram"])} />
          </div>
        </div>
        <div className="border-t border-line pt-8">
          <h2 className="a-h2 mb-4">{t("Заказы и загрузки")}</h2>
          <div className="grid gap-4 md:grid-cols-4">
            <Field label={t("Резерв товара без оплаты, ч")} name="reservationHours" type="number" min={1} defaultValue={Number(s["orders.reservationHours"])} hint={t("После — заказ отменяется, товар возвращается на склад")} />
            <Field label={t("Макс. штук одного варианта")} name="maxQuantityPerItem" type="number" min={1} defaultValue={Number(s["orders.maxQuantityPerItem"])} />
            <Field label={t("Макс. размер фото, МБ")} name="maxFileMb" type="number" min={1} defaultValue={Number(s["uploads.maxFileMb"])} hint={t("На Vercel фото идут напрямую в S3")} />
            <Field label={t("Корзина «брошена» через, ч")} name="abandonedCartHours" type="number" min={1} defaultValue={Number(s["marketing.abandonedCartHours"])} />
          </div>
        </div>
      </ActionForm>
      <ActionForm action={saveLocation} submit={t("Сохранить адрес")} className="a-card mb-6 space-y-5">
        <div>
          <h2 className="a-h2 mb-1">{t("Адрес магазина")}</h2>
          <p className="a-hint">{t("Блок «Найдите нас» на главной и в контактах. Пока адрес на русском пустой, блок скрыт.")}</p>
        </div>
        <I18nFields label={t("Адрес")} name="address" values={{ ru: loc?.addressRu, uz: loc?.addressUz, en: loc?.addressEn }} />
        <I18nFields label={t("Ориентир")} name="landmark" values={{ ru: loc?.landmarkRu, uz: loc?.landmarkUz, en: loc?.landmarkEn }} />
        <Field label={t("Точка на карте")} name="point" defaultValue={loc?.lat != null ? `${loc.lat}, ${loc.lon}` : ""} placeholder="41.311, 69.279" hint={t("Координаты или полная ссылка из Яндекс Карт или Google Maps")} />
        <fieldset>
          <legend className="a-label">{t("Часы работы")}</legend>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7">
            {days.map((label, i) => <Field key={i} label={label} name={`day${i}`} defaultValue={loc?.hours[i]} placeholder="10:00–22:00" />)}
          </div>
          <p className="a-hint mt-2">{t("Выходной — оставьте поле пустым.")}</p>
        </fieldset>
      </ActionForm>
      <section className="a-card overflow-x-auto">
        <h2 className="a-h2">{t("Интеграции (переменные окружения)")}</h2>
        <p className="a-hint mb-5 mt-1 max-w-3xl">{t("Секреты не хранятся в базе и не показываются здесь. Меняются в настройках хостинга (Vercel → Settings → Environment Variables) — см. docs/DEPLOY.md.")}</p>
        <table className="a-table"><tbody>{env.map(([k, v, ok]) => <tr key={k}><td>{k}</td><td className="text-right"><Pill tone={ok ? "ok" : "warn"}>{v}</Pill></td></tr>)}</tbody></table>
      </section>
    </>
  );
}
