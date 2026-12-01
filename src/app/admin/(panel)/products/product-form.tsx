import { Field, Check, Select, I18nFields } from "@/components/admin/parts";

type Opt = { id: string; label: string; hint?: string };
type ProductLike = {
  id: string; sku: string; slug: string; categoryId: string; price: number; compareAtPrice: number | null; costPrice: number | null;
  status: string; isNew: boolean; isBestseller: boolean;
  nameRu: string; nameUz: string; nameEn: string; descriptionRu: string; descriptionUz: string; descriptionEn: string;
  seoTitleRu: string; seoTitleUz: string; seoTitleEn: string; seoDescriptionRu: string; seoDescriptionUz: string; seoDescriptionEn: string;
};

/** Shared fields for create/update (rendered on the server inside an ActionForm). */
export function ProductFields({ p, categories, colors, sizes, showCost }: { p?: ProductLike; categories: Opt[]; colors?: Opt[]; sizes?: Opt[]; showCost: boolean }) {
  return (
    <div className="space-y-5">
      {p && <input type="hidden" name="id" value={p.id} />}
      <div className="grid gap-3 md:grid-cols-4">
        <Field label="Артикул (SKU)" name="sku" defaultValue={p?.sku} required placeholder="NDS-DR-001" hint="Варианты получат SKU вида NDS-DR-001-BLK-M" />
        <Select label="Категория" name="categoryId" defaultValue={p?.categoryId} required options={[{ value: "", label: "— выберите —" }, ...categories.map((c) => ({ value: c.id, label: c.label }))]} />
        <Select label="Статус" name="status" defaultValue={p?.status ?? "DRAFT"} options={[{ value: "DRAFT", label: "Черновик (не виден)" }, { value: "ACTIVE", label: "Активен (в продаже)" }, { value: "ARCHIVED", label: "Архив" }]} />
        <Field label="Slug (URL)" name="slug" defaultValue={p?.slug} placeholder="создастся из названия" />
      </div>
      <I18nFields label="Название" name="name" required values={p && { ru: p.nameRu, uz: p.nameUz, en: p.nameEn }} />
      <div className="grid gap-3 md:grid-cols-4">
        <Field label="Цена, UZS" name="price" type="number" min={1} defaultValue={p?.price} required />
        <Field label="Старая цена (для скидки)" name="compareAtPrice" type="number" min={0} defaultValue={p?.compareAtPrice} hint="Должна быть больше цены" />
        {showCost && <Field label="Себестоимость (внутр.)" name="costPrice" type="number" min={0} defaultValue={p?.costPrice} hint="Не показывается покупателям" />}
        <div className="flex flex-col justify-end gap-2 pb-2">
          <Check label="Новинка" name="isNew" defaultChecked={p?.isNew} />
          <Check label="Хит продаж" name="isBestseller" defaultChecked={p?.isBestseller} />
        </div>
      </div>
      <I18nFields label="Описание" name="description" textarea values={p && { ru: p.descriptionRu, uz: p.descriptionUz, en: p.descriptionEn }} />
      <details className="rounded-md border border-line p-3">
        <summary className="cursor-pointer text-sm font-medium">SEO (необязательно)</summary>
        <div className="mt-3 space-y-3">
          <I18nFields label="SEO title" name="seoTitle" values={p && { ru: p.seoTitleRu, uz: p.seoTitleUz, en: p.seoTitleEn }} />
          <I18nFields label="SEO description" name="seoDescription" textarea values={p && { ru: p.seoDescriptionRu, uz: p.seoDescriptionUz, en: p.seoDescriptionEn }} />
        </div>
      </details>
      {colors && sizes && <VariantPicker colors={colors} sizes={sizes} />}
    </div>
  );
}

export function VariantPicker({ colors, sizes }: { colors: Opt[]; sizes: Opt[] }) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <fieldset>
        <legend className="a-label">Цвета</legend>
        <div className="flex flex-wrap gap-2">
          {colors.map((c) => (
            <label key={c.id} className="flex items-center gap-2 rounded border border-line px-2 py-1 text-sm">
              <input type="checkbox" name="colors[]" value={c.id} className="accent-ink" />
              <span className="size-3 rounded-full border border-line" style={{ background: c.hint }} />
              {c.label}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="a-label">Размеры</legend>
        <div className="flex flex-wrap gap-2">
          {sizes.map((s) => (
            <label key={s.id} className="flex items-center gap-2 rounded border border-line px-2 py-1 text-sm">
              <input type="checkbox" name="sizes[]" value={s.id} className="accent-ink" />
              {s.label}
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );
}
