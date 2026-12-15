import { Field, Check, Select, I18nFields } from "@/components/admin/parts";
import { getAdminT } from "@/server/admin-lang";

type Opt = { id: string; label: string; hint?: string };
type ProductLike = {
  id: string; sku: string; slug: string; categoryId: string; price: number; compareAtPrice: number | null; costPrice: number | null;
  status: string; isNew: boolean; isBestseller: boolean;
  nameRu: string; nameUz: string; nameEn: string; descriptionRu: string; descriptionUz: string; descriptionEn: string;
  seoTitleRu: string; seoTitleUz: string; seoTitleEn: string; seoDescriptionRu: string; seoDescriptionUz: string; seoDescriptionEn: string;
};

/** Shared fields for create/update (rendered on the server inside an ActionForm). */
export async function ProductFields({ p, categories, colors, sizes, showCost }: { p?: ProductLike; categories: Opt[]; colors?: Opt[]; sizes?: Opt[]; showCost: boolean }) {
  const t = await getAdminT();
  return (
    <div className="space-y-8">
      {p && <input type="hidden" name="id" value={p.id} />}
      <div>
        <h3 className="a-label mb-3 border-b border-line pb-2">{t("Основное")}</h3>
        <div className="grid gap-4 md:grid-cols-4">
          <Field label={t("Артикул (SKU)")} name="sku" defaultValue={p?.sku} required placeholder="NDS-DR-001" hint={p ? t("Варианты получат SKU вида NDS-DR-001-BLK-M") : t("Подставится сам, когда выберете категорию. Можно изменить.")} />
          <Select label={t("Категория")} name="categoryId" defaultValue={p?.categoryId} required options={[{ value: "", label: t("— выберите —") }, ...categories.map((c) => ({ value: c.id, label: c.label }))]} />
          <Select label={t("Статус")} name="status" defaultValue={p?.status ?? "DRAFT"} options={[{ value: "DRAFT", label: t("Черновик (не виден)") }, { value: "ACTIVE", label: t("Активен (в продаже)") }, { value: "ARCHIVED", label: t("Архив") }]} />
          <Field label={t("Slug (адрес страницы)")} name="slug" defaultValue={p?.slug} placeholder={t("создастся из названия")} />
        </div>
      </div>
      <div>
        <h3 className="a-label mb-3 border-b border-line pb-2">{t("Название")}</h3>
        <I18nFields label={t("Название")} name="name" required values={p && { ru: p.nameRu, uz: p.nameUz, en: p.nameEn }} />
      </div>
      <div>
        <h3 className="a-label mb-3 border-b border-line pb-2">{t("Цена")}</h3>
        <div className="grid gap-4 md:grid-cols-4">
          <Field label={t("Цена, сум")} name="price" type="number" min={1} defaultValue={p?.price} required />
          <Field label={t("Старая цена (для скидки)")} name="compareAtPrice" type="number" min={0} defaultValue={p?.compareAtPrice} hint={t("Должна быть больше цены")} />
          {showCost && <Field label={t("Себестоимость (внутр.)")} name="costPrice" type="number" min={0} defaultValue={p?.costPrice} hint={t("Не показывается покупателям")} />}
          <div className="flex flex-col justify-end gap-2.5 pb-2">
            <Check label={t("Новинка")} name="isNew" defaultChecked={p?.isNew} />
            <Check label={t("Хит продаж")} name="isBestseller" defaultChecked={p?.isBestseller} />
          </div>
        </div>
      </div>
      <div>
        <h3 className="a-label mb-3 border-b border-line pb-2">{t("Описание")}</h3>
        <I18nFields label={t("Описание")} name="description" textarea values={p && { ru: p.descriptionRu, uz: p.descriptionUz, en: p.descriptionEn }} />
      </div>
      <details className="border border-line p-4">
        <summary className="cursor-pointer text-[11.5px] font-medium uppercase tracking-[0.14em]">{t("SEO (необязательно)")}</summary>
        <div className="mt-4 space-y-4">
          <I18nFields label="SEO title" name="seoTitle" values={p && { ru: p.seoTitleRu, uz: p.seoTitleUz, en: p.seoTitleEn }} />
          <I18nFields label="SEO description" name="seoDescription" textarea values={p && { ru: p.seoDescriptionRu, uz: p.seoDescriptionUz, en: p.seoDescriptionEn }} />
        </div>
      </details>
      {colors && sizes && (
        <div>
          <h3 className="a-label mb-3 border-b border-line pb-2">{t("Варианты")}</h3>
          <VariantPicker colors={colors} sizes={sizes} />
        </div>
      )}
    </div>
  );
}

export async function VariantPicker({ colors, sizes }: { colors: Opt[]; sizes: Opt[] }) {
  const t = await getAdminT();
  const box = "flex cursor-pointer items-center gap-2 border border-line bg-paper px-3 py-1.5 text-sm transition hover:border-ink has-[:checked]:border-ink has-[:checked]:bg-milk";
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <fieldset>
        <legend className="a-label">{t("Цвета")}</legend>
        <div className="flex flex-wrap gap-2">
          {colors.map((c) => (
            <label key={c.id} className={box}>
              <input type="checkbox" name="colors[]" value={c.id} className="accent-ink" />
              <span className="size-3 rounded-full border border-line" style={{ background: c.hint }} />
              {c.label}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="a-label">{t("Размеры")}</legend>
        <div className="flex flex-wrap gap-2">
          {sizes.map((s) => (
            <label key={s.id} className={box}>
              <input type="checkbox" name="sizes[]" value={s.id} className="accent-ink" />
              {s.label}
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );
}
