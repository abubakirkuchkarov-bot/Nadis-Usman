import { requireStaffPage } from "@/server/auth/staff";
import { prisma } from "@/server/db";
import { getAdminLang, adminTitle } from "@/server/admin-lang";
import { makeT, type T } from "@/lib/admin-i18n";
import { formatMoney } from "@/lib/format";
import { PageTitle, Field, Check, Pill, Rows, Row } from "@/components/admin/parts";
import { ActionForm, Submit } from "@/components/admin/ui";
import { deleteRegion, saveCountry, saveRegion } from "./actions";

export const generateMetadata = adminTitle("Доставка");
const REGION_GRID = "grid grid-cols-[repeat(3,minmax(0,1fr))_90px_110px_64px_64px_56px_56px_auto] items-center gap-2";

export default async function ShippingAdmin() {
  await requireStaffPage("shipping.edit");
  const lang = await getAdminLang();
  const t = makeT(lang);
  const countries = await prisma.shippingCountry.findMany({ orderBy: [{ isActive: "desc" }, { sortOrder: "asc" }], include: { regions: { orderBy: { sortOrder: "asc" } } } });
  return (
    <>
      <PageTitle eyebrow={t("Магазин")} title={t("Доставка")} subtitle={t("Страна видна в оформлении заказа только если включена. Цена региона перекрывает цену страны; пустое поле — берётся значение страны.")} />
      <Rows>
        {countries.map((c) => (
          <Row
            key={c.code}
            open={c.isActive}
            summary={
              <>
                <span className="font-medium">{c.code} · {(lang === "uz" && c.nameUz) || c.nameRu}</span>
                <Pill tone={c.isActive ? "ok" : "muted"}>{c.isActive ? t("доставляем") : t("выключена")}</Pill>
                <span className="text-xs text-muted">
                  {formatMoney(c.price, lang)}{c.freeFrom ? ` · ${t("бесплатно от {sum}", { sum: formatMoney(c.freeFrom, lang) })}` : ""} · {t("{min}–{max} дн.", { min: c.etaMinDays, max: c.etaMaxDays })} · {t("регионов: {n}", { n: c.regions.length })}
                </span>
              </>
            }
          >
            <ActionForm action={saveCountry} submit={t("Сохранить страну")}>
              <input type="hidden" name="code" value={c.code} />
              <CountryFields t={t} c={c} />
            </ActionForm>
            <div className="mt-8 overflow-x-auto border-t border-line pt-6">
              <h3 className="a-h2 text-[18px]">{t("Регионы")}</h3>
              <p className="a-hint mb-4 mt-1">{t("Пустая цена или срок — берётся значение страны.")}</p>
              <div className="min-w-[960px] space-y-2">
                <div className={`${REGION_GRID} a-label mb-0 mr-[50px]`}>
                  <span>RU</span><span>UZ</span><span>EN</span><span>{t("Цена")}</span><span>{t("Бесплатно от")}</span><span>{t("Дн. от")}</span><span>{t("Дн. до")}</span><span>{t("Порядок")}</span><span>{t("Вкл.")}</span><span />
                </div>
                {c.regions.map((r) => (
                  <div key={r.id} className="flex items-center gap-2">
                    <ActionForm action={saveRegion} className={`${REGION_GRID} flex-1`}>
                      <input type="hidden" name="id" value={r.id} />
                      <input type="hidden" name="countryCode" value={c.code} />
                      <RegionFields t={t} r={r} />
                      <Submit label="✓" className="h-9 px-3" />
                    </ActionForm>
                    <ActionForm action={deleteRegion} confirm={t("Удалить регион {name}?", { name: r.nameRu })}><input type="hidden" name="id" value={r.id} /><Submit label="✕" danger className="h-9 px-3" /></ActionForm>
                  </div>
                ))}
                <ActionForm action={saveRegion} resetOnSuccess className={`${REGION_GRID} mr-[50px] border-t border-line pt-3`}>
                  <input type="hidden" name="countryCode" value={c.code} />
                  <RegionFields t={t} />
                  <Submit label={`+ ${t("Регион")}`} className="h-9 px-3" />
                </ActionForm>
              </div>
            </div>
          </Row>
        ))}
        <Row summary={<span className="text-[12px] font-medium uppercase tracking-[0.14em]">+ {t("Новая страна")}</span>}>
          <ActionForm action={saveCountry} submit={t("Добавить")} resetOnSuccess>
            <input type="hidden" name="isNew" value="on" />
            <Field label={t("Код ISO (2 буквы)")} name="code" required placeholder="KZ" className="mb-4 w-40" />
            <CountryFields t={t} />
          </ActionForm>
        </Row>
      </Rows>
    </>
  );
}

type C = { nameRu: string; nameUz: string; nameEn: string; phoneCode: string; isActive: boolean; price: number; freeFrom: number | null; etaMinDays: number; etaMaxDays: number; requiresPostalCode: boolean; sortOrder: number };
function CountryFields({ t, c }: { t: T; c?: C }) {
  return (
    <div className="grid gap-4 md:grid-cols-4">
      <Field label={t("Название RU")} name="nameRu" required defaultValue={c?.nameRu} />
      <Field label={t("Название UZ")} name="nameUz" defaultValue={c?.nameUz} />
      <Field label={t("Название EN")} name="nameEn" defaultValue={c?.nameEn} />
      <Field label={t("Телефонный код")} name="phoneCode" defaultValue={c?.phoneCode} placeholder="+998" />
      <Field label={t("Цена доставки, сум")} name="price" type="number" min={0} defaultValue={c?.price ?? 0} />
      <Field label={t("Бесплатно от, сум")} name="freeFrom" type="number" min={0} defaultValue={c?.freeFrom} />
      <Field label={t("Срок от, дней")} name="etaMinDays" type="number" min={0} defaultValue={c?.etaMinDays ?? 1} />
      <Field label={t("Срок до, дней")} name="etaMaxDays" type="number" min={0} defaultValue={c?.etaMaxDays ?? 3} />
      <Field label={t("Порядок")} name="sortOrder" type="number" defaultValue={c?.sortOrder ?? 0} />
      <div className="flex flex-col justify-end gap-2.5 pb-1 md:col-span-3">
        <Check label={t("Доставляем в эту страну")} name="isActive" defaultChecked={c?.isActive} />
        <Check label={t("Обязателен почтовый индекс")} name="requiresPostalCode" defaultChecked={c?.requiresPostalCode} />
      </div>
    </div>
  );
}
function RegionFields({ t, r }: { t: T; r?: { nameRu: string; nameUz: string; nameEn: string; price: number | null; freeFrom: number | null; etaMinDays: number | null; etaMaxDays: number | null; isActive: boolean; sortOrder: number } }) {
  const n = "a-input h-9 text-[13px]";
  return (
    <>
      <input name="nameRu" defaultValue={r?.nameRu} required placeholder="RU" className={n} aria-label={t("Регион RU")} />
      <input name="nameUz" defaultValue={r?.nameUz} placeholder="UZ" className={n} aria-label={t("Регион UZ")} />
      <input name="nameEn" defaultValue={r?.nameEn} placeholder="EN" className={n} aria-label={t("Регион EN")} />
      <input name="price" type="number" min={0} defaultValue={r?.price ?? ""} className={n} aria-label={t("Цена")} />
      <input name="freeFrom" type="number" min={0} defaultValue={r?.freeFrom ?? ""} className={n} aria-label={t("Бесплатно от")} />
      <input name="etaMinDays" type="number" min={0} defaultValue={r?.etaMinDays ?? ""} className={n} aria-label={t("Срок от")} />
      <input name="etaMaxDays" type="number" min={0} defaultValue={r?.etaMaxDays ?? ""} className={n} aria-label={t("Срок до")} />
      <input name="sortOrder" type="number" defaultValue={r?.sortOrder ?? 0} className={n} aria-label={t("Порядок")} />
      <input type="checkbox" name="isActive" defaultChecked={r?.isActive ?? true} className="size-4 justify-self-center accent-ink" aria-label={t("Вкл.")} />
    </>
  );
}
