import { requireStaffPage } from "@/server/auth/staff";
import { prisma } from "@/server/db";
import { getAdminLang, adminTitle } from "@/server/admin-lang";
import { makeT, type T } from "@/lib/admin-i18n";
import { PageTitle, Field, Check, Select, I18nFields, Pill } from "@/components/admin/parts";
import { ActionForm, Submit } from "@/components/admin/ui";
import { deleteCategory, deleteColor, deleteSize, saveCategory, saveColor, saveSize } from "./actions";

export const generateMetadata = adminTitle("Категории");

const COLOR_GRID = "grid grid-cols-[44px_72px_repeat(3,minmax(0,1fr))_64px_auto] items-center gap-2";
const SIZE_GRID = "grid grid-cols-[72px_repeat(3,minmax(0,1fr))_64px_auto] items-center gap-2";

export default async function CategoriesAdmin() {
  await requireStaffPage("categories.edit");
  const lang = await getAdminLang();
  const t = makeT(lang);
  const [cats, colors, sizes] = await Promise.all([
    prisma.category.findMany({ orderBy: [{ sortOrder: "asc" }], include: { _count: { select: { products: true } }, parent: { select: { nameRu: true, nameUz: true } } } }),
    prisma.color.findMany({ orderBy: { sortOrder: "asc" }, include: { _count: { select: { variants: true } } } }),
    prisma.size.findMany({ orderBy: { sortOrder: "asc" }, include: { _count: { select: { variants: true } } } }),
  ]);
  const name = (x: { nameRu: string; nameUz: string }) => (lang === "uz" && x.nameUz) || x.nameRu;
  const parents = [{ value: "", label: t("— верхний уровень —") }, ...cats.filter((c) => !c.parentId).map((c) => ({ value: c.id, label: name(c) }))];
  return (
    <>
      <PageTitle eyebrow={t("Каталог")} title={t("Категории, цвета, размеры")} subtitle={t("Справочники каталога. Названия заполняются на трёх языках сайта. Код цвета и размера входит в артикул варианта.")} />

      <section aria-labelledby="cats">
        <h2 id="cats" className="a-h2 mb-4">{t("Категории")}</h2>
        <div className="border border-line bg-paper">
          {cats.map((c) => (
            <details key={c.id} className="group border-b border-line last:border-b-0">
              <summary className="flex cursor-pointer list-none flex-wrap items-center gap-3 px-6 py-4 transition hover:bg-ivory">
                <span className="text-muted transition group-open:rotate-90" aria-hidden>›</span>
                <span className="font-medium">{c.parent ? <span className="text-muted">{name(c.parent)} → </span> : ""}{name(c)}</span>
                <span className="text-xs text-muted">/{c.slug} · {t("товаров: {n}", { n: c._count.products })}</span>
                {!c.isActive && <Pill tone="muted">{t("скрыта")}</Pill>}
                <span className="ml-auto text-[11px] uppercase tracking-[0.14em] text-ink-soft">{t("Изменить")}</span>
              </summary>
              <div className="border-t border-line bg-ivory/50 px-6 py-6">
                <ActionForm action={saveCategory} submit={t("Сохранить")} className="space-y-4">
                  <input type="hidden" name="id" value={c.id} />
                  <CatFields t={t} c={c} parents={parents.filter((p) => p.value !== c.id)} />
                </ActionForm>
                <ActionForm action={deleteCategory} confirm={t("Удалить категорию «{name}»?", { name: name(c) })} className="mt-6 border-t border-line pt-4">
                  <input type="hidden" name="id" value={c.id} />
                  <Submit label={t("Удалить категорию")} danger />
                </ActionForm>
              </div>
            </details>
          ))}
          <details className="group" open={cats.length === 0}>
            <summary className="flex cursor-pointer list-none items-center gap-3 px-6 py-4 text-[12px] font-medium uppercase tracking-[0.14em] transition hover:bg-ivory">+ {t("Новая категория")}</summary>
            <div className="border-t border-line bg-ivory/50 px-6 py-6">
              <ActionForm action={saveCategory} submit={t("Создать")} resetOnSuccess className="space-y-4">
                <CatFields t={t} parents={parents} />
              </ActionForm>
            </div>
          </details>
        </div>
      </section>

      <div className="mt-12 grid gap-6 2xl:grid-cols-2">
        <section className="a-card overflow-x-auto">
          <h2 className="a-h2">{t("Цвета")}</h2>
          <p className="a-hint mb-5 mt-1">{t("Код цвета входит в SKU варианта (например NDS-DR-001-BLK-M). Цвет, который уже используется в товарах, удалить нельзя.")}</p>
          <div className="min-w-[620px] space-y-2">
            <div className={`${COLOR_GRID} a-label mb-0`}>
              <span /><span>{t("Код")}</span><span>RU</span><span>UZ</span><span>EN</span><span>{t("Порядок")}</span><span />
            </div>
            {colors.map((c) => (
              <div key={c.id} className="flex items-center gap-2">
                <ActionForm action={saveColor} className={`${COLOR_GRID} flex-1`}>
                  <input type="hidden" name="id" value={c.id} />
                  <ColorFields t={t} c={c} />
                  <Submit label="✓" className="h-10 px-3" />
                </ActionForm>
                {c._count.variants === 0 ? (
                  <ActionForm action={deleteColor} confirm={t("Удалить цвет?")}><input type="hidden" name="id" value={c.id} /><Submit label="✕" danger className="h-10 px-3" /></ActionForm>
                ) : <span className="w-[42px]" />}
              </div>
            ))}
            <ActionForm action={saveColor} resetOnSuccess className={`${COLOR_GRID} mr-[50px] border-t border-line pt-3`}>
              <ColorFields t={t} />
              <Submit label={`+ ${t("Добавить")}`} className="h-10 px-3" />
            </ActionForm>
          </div>
        </section>
        <section className="a-card overflow-x-auto">
          <h2 className="a-h2">{t("Размеры")}</h2>
          <p className="a-hint mb-5 mt-1">{t("Подпись показывается покупателю. Размер ONE — «единый размер».")}</p>
          <div className="min-w-[560px] space-y-2">
            <div className={`${SIZE_GRID} a-label mb-0`}>
              <span>{t("Код")}</span><span>RU</span><span>UZ</span><span>EN</span><span>{t("Порядок")}</span><span />
            </div>
            {sizes.map((s) => (
              <div key={s.id} className="flex items-center gap-2">
                <ActionForm action={saveSize} className={`${SIZE_GRID} flex-1`}>
                  <input type="hidden" name="id" value={s.id} />
                  <SizeFields t={t} s={s} />
                  <Submit label="✓" className="h-10 px-3" />
                </ActionForm>
                {s._count.variants === 0 ? (
                  <ActionForm action={deleteSize} confirm={t("Удалить размер?")}><input type="hidden" name="id" value={s.id} /><Submit label="✕" danger className="h-10 px-3" /></ActionForm>
                ) : <span className="w-[42px]" />}
              </div>
            ))}
            <ActionForm action={saveSize} resetOnSuccess className={`${SIZE_GRID} mr-[50px] border-t border-line pt-3`}>
              <SizeFields t={t} />
              <Submit label={`+ ${t("Добавить")}`} className="h-10 px-3" />
            </ActionForm>
          </div>
        </section>
      </div>
    </>
  );
}

type Cat = { slug: string; parentId: string | null; sortOrder: number; isActive: boolean; nameRu: string; nameUz: string; nameEn: string; descriptionRu: string; descriptionUz: string; descriptionEn: string };
function CatFields({ t, c, parents }: { t: T; c?: Cat; parents: { value: string; label: string }[] }) {
  return (
    <>
      <I18nFields label={t("Название")} name="name" required values={c && { ru: c.nameRu, uz: c.nameUz, en: c.nameEn }} />
      <div className="grid gap-4 md:grid-cols-4">
        <Field label={t("Slug (адрес страницы)")} name="slug" defaultValue={c?.slug} placeholder={t("создастся из названия")} />
        <Select label={t("Родитель")} name="parentId" defaultValue={c?.parentId} options={parents} />
        <Field label={t("Порядок")} name="sortOrder" type="number" defaultValue={c?.sortOrder ?? 0} />
        <div className="flex items-end pb-2.5"><Check label={t("Показывать на сайте")} name="isActive" defaultChecked={c?.isActive ?? true} /></div>
      </div>
      <I18nFields label={t("Описание")} name="description" textarea values={c && { ru: c.descriptionRu, uz: c.descriptionUz, en: c.descriptionEn }} />
    </>
  );
}
function ColorFields({ t, c }: { t: T; c?: { code: string; nameRu: string; nameUz: string; nameEn: string; hex: string; sortOrder: number } }) {
  return (
    <>
      <input name="hex" type="color" defaultValue={c?.hex ?? "#000000"} className="h-10 w-11 cursor-pointer border border-line bg-paper p-1" aria-label={t("Цвет")} />
      <input name="code" defaultValue={c?.code} placeholder="BLK" required className="a-input uppercase" aria-label={t("Код")} />
      <input name="nameRu" defaultValue={c?.nameRu} placeholder="RU" required className="a-input" aria-label={t("Название RU")} />
      <input name="nameUz" defaultValue={c?.nameUz} placeholder="UZ" className="a-input" aria-label={t("Название UZ")} />
      <input name="nameEn" defaultValue={c?.nameEn} placeholder="EN" className="a-input" aria-label={t("Название EN")} />
      <input name="sortOrder" type="number" defaultValue={c?.sortOrder ?? 0} className="a-input" aria-label={t("Порядок")} />
    </>
  );
}
function SizeFields({ t, s }: { t: T; s?: { code: string; labelRu: string; labelUz: string; labelEn: string; sortOrder: number } }) {
  return (
    <>
      <input name="code" defaultValue={s?.code} placeholder="M" required className="a-input uppercase" aria-label={t("Код")} />
      <input name="labelRu" defaultValue={s?.labelRu} placeholder="RU" required className="a-input" aria-label={t("Подпись RU")} />
      <input name="labelUz" defaultValue={s?.labelUz} placeholder="UZ" className="a-input" aria-label={t("Подпись UZ")} />
      <input name="labelEn" defaultValue={s?.labelEn} placeholder="EN" className="a-input" aria-label={t("Подпись EN")} />
      <input name="sortOrder" type="number" defaultValue={s?.sortOrder ?? 0} className="a-input" aria-label={t("Порядок")} />
    </>
  );
}
