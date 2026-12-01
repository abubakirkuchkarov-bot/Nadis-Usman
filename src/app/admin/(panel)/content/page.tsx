import Link from "next/link";
import { requireStaffPage } from "@/server/auth/staff";
import { prisma } from "@/server/db";
import { PageTitle, Field, Check, I18nFields } from "@/components/admin/parts";
import { ActionForm, Submit } from "@/components/admin/ui";
import { ImageUrlField } from "@/components/admin/image-url-field";
import { deleteCollection, deleteInstagram, saveBlock, saveCollection, saveInstagram } from "./actions";

export const metadata = { title: "Контент" };
const TABS = { pages: "Страницы", home: "Главная", collections: "Коллекции", instagram: "Instagram" } as const;
type Tab = keyof typeof TABS;
const PAGES = [["delivery", "Доставка и оплата"], ["returns", "Обмен и возврат"], ["privacy", "Политика конфиденциальности"], ["terms", "Публичная оферта"], ["about", "О бренде"], ["contacts", "Контакты"]] as const;
const HOME = [["home.hero.title", "Заголовок главного экрана (если нет баннера)"], ["home.hero.subtitle", "Подзаголовок главного экрана"]] as const;

export default async function ContentAdmin({ searchParams }: PageProps<"/admin/content">) {
  await requireStaffPage("content.edit");
  const sp = await searchParams;
  const tab: Tab = typeof sp.tab === "string" && sp.tab in TABS ? (sp.tab as Tab) : "pages";
  return (
    <>
      <PageTitle title="Контент" />
      <nav className="mb-6 flex flex-wrap gap-2">{(Object.keys(TABS) as Tab[]).map((t) => <Link key={t} href={`/admin/content?tab=${t}`} className={t === tab ? "a-btn" : "a-btn-ghost"}>{TABS[t]}</Link>)}</nav>
      {tab === "pages" && <Pages />}
      {tab === "home" && <Home />}
      {tab === "collections" && <Collections />}
      {tab === "instagram" && <Instagram />}
    </>
  );
}

async function Blocks({ items }: { items: readonly (readonly [string, string])[] }) {
  const rows = await prisma.contentBlock.findMany({ where: { key: { in: items.map((i) => i[0]) } } });
  const get = (k: string) => rows.find((r) => r.key === k);
  return (
    <div className="space-y-3">
      {items.map(([key, label]) => {
        const r = get(key);
        const long = key.startsWith("page.") && !key.endsWith(".title");
        return (
          <ActionForm key={key} action={saveBlock} submit="Сохранить" className="a-card">
            <h2 className="mb-3 text-sm font-semibold">{label} <span className="font-normal text-muted">({key})</span></h2>
            <input type="hidden" name="key" value={key} />
            <I18nFields label="Текст" name="value" textarea={long} values={{ ru: r?.valueRu, uz: r?.valueUz, en: r?.valueEn }} />
            {long && <p className="mt-2 text-xs text-muted">Пустая строка — новый абзац. Абзац, начинающийся с «## », — подзаголовок.</p>}
          </ActionForm>
        );
      })}
    </div>
  );
}

function Pages() {
  return (
    <>
      <p className="mb-4 rounded-md bg-warn/10 p-3 text-sm">Юридические тексты (оферта, политика конфиденциальности, возврат) должен проверить владелец/юрист — шаблоны в базе нужно заменить реальными условиями магазина.</p>
      <Blocks items={PAGES.flatMap(([k, l]) => [[`page.${k}.title`, `${l} — заголовок`], [`page.${k}`, `${l} — текст`]] as const)} />
    </>
  );
}
function Home() {
  return <Blocks items={HOME} />;
}

async function Collections() {
  const [cols, products] = await Promise.all([
    prisma.collection.findMany({ orderBy: { sortOrder: "asc" }, include: { products: { orderBy: { sortOrder: "asc" }, select: { productId: true } } } }),
    prisma.product.findMany({ where: { status: { not: "ARCHIVED" } }, select: { id: true, nameRu: true, sku: true }, orderBy: { nameRu: "asc" } }),
  ]);
  const fields = (c?: (typeof cols)[number]) => {
    const sel = new Set(c?.products.map((p) => p.productId));
    return (
      <div className="space-y-3">
        <I18nFields label="Название" name="name" required values={c && { ru: c.nameRu, uz: c.nameUz, en: c.nameEn }} />
        <div className="grid gap-3 md:grid-cols-3">
          <Field label="Slug" name="slug" defaultValue={c?.slug} placeholder="из названия" />
          <Field label="Порядок" name="sortOrder" type="number" defaultValue={c?.sortOrder ?? 0} />
          <div className="flex items-end pb-2"><Check label="Показывать" name="isActive" defaultChecked={c?.isActive ?? true} /></div>
        </div>
        <ImageUrlField name="imageUrl" label="Обложка" defaultValue={c?.imageUrl} folder="collections" />
        <I18nFields label="Описание" name="description" textarea values={c && { ru: c.descriptionRu, uz: c.descriptionUz, en: c.descriptionEn }} />
        <fieldset>
          <legend className="a-label">Товары коллекции</legend>
          <div className="grid max-h-64 gap-1 overflow-y-auto sm:grid-cols-2 xl:grid-cols-3">
            {products.map((p) => <label key={p.id} className="flex items-center gap-2 text-sm"><input type="checkbox" name="productIds[]" value={p.id} defaultChecked={sel.has(p.id)} className="accent-ink" /><span className="truncate">{p.nameRu} <span className="text-xs text-muted">{p.sku}</span></span></label>)}
          </div>
        </fieldset>
      </div>
    );
  };
  return (
    <div className="space-y-3">
      {cols.map((c) => (
        <details key={c.id} className="a-card">
          <summary className="cursor-pointer"><span className="font-medium">{c.nameRu}</span> <span className="text-xs text-muted">/{c.slug} · товаров: {c.products.length}{c.isActive ? "" : " · скрыта"}</span></summary>
          <ActionForm action={saveCollection} submit="Сохранить" className="mt-4"><input type="hidden" name="id" value={c.id} />{fields(c)}</ActionForm>
          <ActionForm action={deleteCollection} confirm="Удалить коллекцию? Товары не удаляются." className="mt-3"><input type="hidden" name="id" value={c.id} /><Submit label="Удалить" danger /></ActionForm>
        </details>
      ))}
      <details className="a-card" open={!cols.length}>
        <summary className="cursor-pointer font-medium">+ Новая коллекция</summary>
        <ActionForm action={saveCollection} submit="Создать" resetOnSuccess className="mt-4">{fields()}</ActionForm>
      </details>
    </div>
  );
}

async function Instagram() {
  const posts = await prisma.instagramPost.findMany({ orderBy: { sortOrder: "asc" } });
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted">Плитки блока «Instagram» на главной: загрузите фото и укажите ссылку на пост. Автоматический импорт из Instagram требует Meta API-доступа и не подключён.</p>
      {posts.map((p) => (
        <div key={p.id} className="a-card flex flex-wrap items-end gap-3">
          <ActionForm action={saveInstagram} submit="Сохранить" inline className="grid flex-1 gap-3 md:grid-cols-[2fr_2fr_80px_auto]">
            <input type="hidden" name="id" value={p.id} />
            <ImageUrlField name="imageUrl" label="Фото" defaultValue={p.imageUrl} folder="instagram" />
            <Field label="Ссылка на пост" name="href" defaultValue={p.href} required />
            <Field label="Порядок" name="sortOrder" type="number" defaultValue={p.sortOrder} />
            <div className="pb-2"><Check label="Показывать" name="isActive" defaultChecked={p.isActive} /></div>
          </ActionForm>
          <ActionForm action={deleteInstagram} confirm="Удалить?"><input type="hidden" name="id" value={p.id} /><Submit label="✕" danger /></ActionForm>
        </div>
      ))}
      <ActionForm action={saveInstagram} submit="Добавить" resetOnSuccess className="a-card grid gap-3 md:grid-cols-[2fr_2fr_80px_auto]">
        <ImageUrlField name="imageUrl" label="Фото" folder="instagram" />
        <Field label="Ссылка на пост" name="href" required placeholder="https://www.instagram.com/p/..." />
        <Field label="Порядок" name="sortOrder" type="number" defaultValue={0} />
        <div className="pb-2"><Check label="Показывать" name="isActive" defaultChecked /></div>
      </ActionForm>
    </div>
  );
}
