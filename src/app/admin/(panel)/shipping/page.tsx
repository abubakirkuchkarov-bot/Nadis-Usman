import { requireStaffPage } from "@/server/auth/staff";
import { prisma } from "@/server/db";
import { formatMoney } from "@/lib/format";
import { PageTitle, Field, Check } from "@/components/admin/parts";
import { ActionForm, Submit } from "@/components/admin/ui";
import { deleteRegion, saveCountry, saveRegion } from "./actions";

export const metadata = { title: "Доставка" };

export default async function ShippingAdmin() {
  await requireStaffPage("shipping.edit");
  const countries = await prisma.shippingCountry.findMany({ orderBy: [{ isActive: "desc" }, { sortOrder: "asc" }], include: { regions: { orderBy: { sortOrder: "asc" } } } });
  return (
    <>
      <PageTitle title="Доставка" subtitle="Страна видна в оформлении заказа только если включена. Цена региона перекрывает цену страны; пустое поле — берётся значение страны." />
      <div className="space-y-4">
        {countries.map((c) => (
          <details key={c.code} className="a-card" open={c.isActive}>
            <summary className="flex cursor-pointer flex-wrap items-center gap-3">
              <span className="font-medium">{c.code} · {c.nameRu}</span>
              <span className={`rounded px-2 text-xs ${c.isActive ? "bg-emerald-100 text-emerald-900" : "bg-stone-200"}`}>{c.isActive ? "доставляем" : "выключена"}</span>
              <span className="text-xs text-muted">{formatMoney(c.price)}{c.freeFrom ? ` · бесплатно от ${formatMoney(c.freeFrom)}` : ""} · {c.etaMinDays}–{c.etaMaxDays} дн. · регионов: {c.regions.length}</span>
            </summary>
            <ActionForm action={saveCountry} submit="Сохранить страну" className="mt-4">
              <input type="hidden" name="code" value={c.code} />
              <CountryFields c={c} />
            </ActionForm>
            <h3 className="mb-2 mt-6 text-sm font-semibold">Регионы</h3>
            <div className="space-y-2">
              {c.regions.map((r) => (
                <div key={r.id} className="flex flex-wrap items-end gap-2">
                  <ActionForm action={saveRegion} className="flex flex-wrap items-end gap-2">
                    <input type="hidden" name="id" value={r.id} />
                    <input type="hidden" name="countryCode" value={c.code} />
                    <RegionFields r={r} />
                    <Submit label="✓" />
                  </ActionForm>
                  <ActionForm action={deleteRegion} confirm={`Удалить регион ${r.nameRu}?`}><input type="hidden" name="id" value={r.id} /><Submit label="✕" danger /></ActionForm>
                </div>
              ))}
              <ActionForm action={saveRegion} resetOnSuccess className="flex flex-wrap items-end gap-2 border-t border-line pt-3">
                <input type="hidden" name="countryCode" value={c.code} />
                <RegionFields />
                <Submit label="+ Регион" />
              </ActionForm>
            </div>
          </details>
        ))}
        <details className="a-card">
          <summary className="cursor-pointer font-medium">+ Новая страна</summary>
          <ActionForm action={saveCountry} submit="Добавить" resetOnSuccess className="mt-4">
            <input type="hidden" name="isNew" value="on" />
            <Field label="Код ISO (2 буквы)" name="code" required placeholder="KZ" className="mb-3 w-40" />
            <CountryFields />
          </ActionForm>
        </details>
      </div>
    </>
  );
}

type C = { nameRu: string; nameUz: string; nameEn: string; phoneCode: string; isActive: boolean; price: number; freeFrom: number | null; etaMinDays: number; etaMaxDays: number; requiresPostalCode: boolean; sortOrder: number };
function CountryFields({ c }: { c?: C }) {
  return (
    <div className="grid gap-3 md:grid-cols-4">
      <Field label="Название RU" name="nameRu" required defaultValue={c?.nameRu} />
      <Field label="Название UZ" name="nameUz" defaultValue={c?.nameUz} />
      <Field label="Название EN" name="nameEn" defaultValue={c?.nameEn} />
      <Field label="Телефонный код" name="phoneCode" defaultValue={c?.phoneCode} placeholder="+998" />
      <Field label="Цена доставки, UZS" name="price" type="number" min={0} defaultValue={c?.price ?? 0} />
      <Field label="Бесплатно от, UZS" name="freeFrom" type="number" min={0} defaultValue={c?.freeFrom} />
      <Field label="Срок от, дней" name="etaMinDays" type="number" min={0} defaultValue={c?.etaMinDays ?? 1} />
      <Field label="Срок до, дней" name="etaMaxDays" type="number" min={0} defaultValue={c?.etaMaxDays ?? 3} />
      <Field label="Порядок" name="sortOrder" type="number" defaultValue={c?.sortOrder ?? 0} />
      <div className="flex flex-col justify-end gap-2 pb-1 md:col-span-3">
        <Check label="Доставляем в эту страну" name="isActive" defaultChecked={c?.isActive} />
        <Check label="Обязателен почтовый индекс" name="requiresPostalCode" defaultChecked={c?.requiresPostalCode} />
      </div>
    </div>
  );
}
function RegionFields({ r }: { r?: { nameRu: string; nameUz: string; nameEn: string; price: number | null; freeFrom: number | null; etaMinDays: number | null; etaMaxDays: number | null; isActive: boolean; sortOrder: number } }) {
  const n = "a-input h-9 text-xs";
  return (
    <>
      <input name="nameRu" defaultValue={r?.nameRu} required placeholder="RU" className={`${n} w-36`} aria-label="Регион RU" />
      <input name="nameUz" defaultValue={r?.nameUz} placeholder="UZ" className={`${n} w-32`} aria-label="Регион UZ" />
      <input name="nameEn" defaultValue={r?.nameEn} placeholder="EN" className={`${n} w-32`} aria-label="Регион EN" />
      <input name="price" type="number" min={0} defaultValue={r?.price ?? ""} placeholder="цена" className={`${n} w-24`} aria-label="Цена" />
      <input name="freeFrom" type="number" min={0} defaultValue={r?.freeFrom ?? ""} placeholder="бесплатно от" className={`${n} w-28`} aria-label="Бесплатно от" />
      <input name="etaMinDays" type="number" min={0} defaultValue={r?.etaMinDays ?? ""} placeholder="дн. от" className={`${n} w-16`} aria-label="Срок от" />
      <input name="etaMaxDays" type="number" min={0} defaultValue={r?.etaMaxDays ?? ""} placeholder="до" className={`${n} w-16`} aria-label="Срок до" />
      <input name="sortOrder" type="number" defaultValue={r?.sortOrder ?? 0} className={`${n} w-14`} aria-label="Порядок" />
      <label className="flex items-center gap-1 text-xs"><input type="checkbox" name="isActive" defaultChecked={r?.isActive ?? true} className="accent-ink" />вкл.</label>
    </>
  );
}
