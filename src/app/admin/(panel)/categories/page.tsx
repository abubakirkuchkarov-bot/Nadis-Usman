import { requireStaffPage } from "@/server/auth/staff";
import { prisma } from "@/server/db";
import { PageTitle, Field, Check, Select, I18nFields } from "@/components/admin/parts";
import { ActionForm, Submit } from "@/components/admin/ui";
import { deleteCategory, deleteColor, deleteSize, saveCategory, saveColor, saveSize } from "./actions";

export const metadata = { title: "Категории" };

export default async function CategoriesAdmin() {
  await requireStaffPage("categories.edit");
  const [cats, colors, sizes] = await Promise.all([
    prisma.category.findMany({ orderBy: [{ sortOrder: "asc" }], include: { _count: { select: { products: true } }, parent: { select: { nameRu: true } } } }),
    prisma.color.findMany({ orderBy: { sortOrder: "asc" }, include: { _count: { select: { variants: true } } } }),
    prisma.size.findMany({ orderBy: { sortOrder: "asc" }, include: { _count: { select: { variants: true } } } }),
  ]);
  const parents = [{ value: "", label: "— верхний уровень —" }, ...cats.filter((c) => !c.parentId).map((c) => ({ value: c.id, label: c.nameRu }))];
  return (
    <>
      <PageTitle title="Категории, цвета и размеры" />
      <section className="space-y-3">
        {cats.map((c) => (
          <details key={c.id} className="a-card">
            <summary className="flex cursor-pointer flex-wrap items-center gap-3">
              <span className="font-medium">{c.parent ? `${c.parent.nameRu} → ` : ""}{c.nameRu}</span>
              <span className="text-xs text-muted">/{c.slug} · товаров: {c._count.products}</span>
              {!c.isActive && <span className="rounded bg-stone-200 px-2 text-xs">скрыта</span>}
            </summary>
            <ActionForm action={saveCategory} submit="Сохранить" className="mt-4 space-y-3">
              <input type="hidden" name="id" value={c.id} />
              <CatFields c={c} parents={parents.filter((p) => p.value !== c.id)} />
            </ActionForm>
            <ActionForm action={deleteCategory} confirm={`Удалить категорию «${c.nameRu}»?`} className="mt-3">
              <input type="hidden" name="id" value={c.id} />
              <Submit label="Удалить категорию" danger />
            </ActionForm>
          </details>
        ))}
        <details className="a-card" open={cats.length === 0}>
          <summary className="cursor-pointer font-medium">+ Новая категория</summary>
          <ActionForm action={saveCategory} submit="Создать" resetOnSuccess className="mt-4 space-y-3">
            <CatFields parents={parents} />
          </ActionForm>
        </details>
      </section>

      <div className="mt-10 grid gap-6 xl:grid-cols-2">
        <section className="a-card">
          <h2 className="mb-1 text-sm font-semibold">Цвета</h2>
          <p className="mb-3 text-xs text-muted">Код цвета входит в SKU варианта (например NDS-DR-001-BLK-M).</p>
          <div className="space-y-2">
            {colors.map((c) => (
              <div key={c.id} className="flex flex-wrap items-end gap-2">
                <ActionForm action={saveColor} className="flex flex-wrap items-end gap-2">
                  <input type="hidden" name="id" value={c.id} />
                  <ColorFields c={c} />
                  <Submit label="✓" />
                </ActionForm>
                {c._count.variants === 0 && (
                  <ActionForm action={deleteColor} confirm="Удалить цвет?"><input type="hidden" name="id" value={c.id} /><Submit label="✕" danger /></ActionForm>
                )}
              </div>
            ))}
            <ActionForm action={saveColor} resetOnSuccess className="flex flex-wrap items-end gap-2 border-t border-line pt-3">
              <ColorFields />
              <Submit label="+ Добавить" />
            </ActionForm>
          </div>
        </section>
        <section className="a-card">
          <h2 className="mb-3 text-sm font-semibold">Размеры</h2>
          <div className="space-y-2">
            {sizes.map((s) => (
              <div key={s.id} className="flex flex-wrap items-end gap-2">
                <ActionForm action={saveSize} className="flex flex-wrap items-end gap-2">
                  <input type="hidden" name="id" value={s.id} />
                  <SizeFields s={s} />
                  <Submit label="✓" />
                </ActionForm>
                {s._count.variants === 0 && (
                  <ActionForm action={deleteSize} confirm="Удалить размер?"><input type="hidden" name="id" value={s.id} /><Submit label="✕" danger /></ActionForm>
                )}
              </div>
            ))}
            <ActionForm action={saveSize} resetOnSuccess className="flex flex-wrap items-end gap-2 border-t border-line pt-3">
              <SizeFields />
              <Submit label="+ Добавить" />
            </ActionForm>
          </div>
        </section>
      </div>
    </>
  );
}

type Cat = { slug: string; parentId: string | null; sortOrder: number; isActive: boolean; nameRu: string; nameUz: string; nameEn: string; descriptionRu: string; descriptionUz: string; descriptionEn: string };
function CatFields({ c, parents }: { c?: Cat; parents: { value: string; label: string }[] }) {
  return (
    <>
      <I18nFields label="Название" name="name" required values={c && { ru: c.nameRu, uz: c.nameUz, en: c.nameEn }} />
      <div className="grid gap-3 md:grid-cols-4">
        <Field label="Slug" name="slug" defaultValue={c?.slug} placeholder="из названия" />
        <Select label="Родитель" name="parentId" defaultValue={c?.parentId} options={parents} />
        <Field label="Порядок" name="sortOrder" type="number" defaultValue={c?.sortOrder ?? 0} />
        <div className="flex items-end pb-2"><Check label="Показывать" name="isActive" defaultChecked={c?.isActive ?? true} /></div>
      </div>
      <I18nFields label="Описание" name="description" textarea values={c && { ru: c.descriptionRu, uz: c.descriptionUz, en: c.descriptionEn }} />
    </>
  );
}
function ColorFields({ c }: { c?: { code: string; nameRu: string; nameUz: string; nameEn: string; hex: string; sortOrder: number } }) {
  return (
    <>
      <input name="hex" type="color" defaultValue={c?.hex ?? "#000000"} className="h-10 w-10 rounded border border-line" aria-label="Цвет" />
      <input name="code" defaultValue={c?.code} placeholder="BLK" required className="a-input w-20" aria-label="Код" />
      <input name="nameRu" defaultValue={c?.nameRu} placeholder="RU" required className="a-input w-28" aria-label="Название RU" />
      <input name="nameUz" defaultValue={c?.nameUz} placeholder="UZ" className="a-input w-28" aria-label="Название UZ" />
      <input name="nameEn" defaultValue={c?.nameEn} placeholder="EN" className="a-input w-28" aria-label="Название EN" />
      <input name="sortOrder" type="number" defaultValue={c?.sortOrder ?? 0} className="a-input w-16" aria-label="Порядок" />
    </>
  );
}
function SizeFields({ s }: { s?: { code: string; labelRu: string; labelUz: string; labelEn: string; sortOrder: number } }) {
  return (
    <>
      <input name="code" defaultValue={s?.code} placeholder="M" required className="a-input w-20" aria-label="Код" />
      <input name="labelRu" defaultValue={s?.labelRu} placeholder="RU" required className="a-input w-32" aria-label="Подпись RU" />
      <input name="labelUz" defaultValue={s?.labelUz} placeholder="UZ" className="a-input w-32" aria-label="Подпись UZ" />
      <input name="labelEn" defaultValue={s?.labelEn} placeholder="EN" className="a-input w-32" aria-label="Подпись EN" />
      <input name="sortOrder" type="number" defaultValue={s?.sortOrder ?? 0} className="a-input w-16" aria-label="Порядок" />
    </>
  );
}
