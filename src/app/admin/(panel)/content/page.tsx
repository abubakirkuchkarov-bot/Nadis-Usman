import { requireStaffPage } from "@/server/auth/staff";
import { prisma } from "@/server/db";
import { getAdminLang, adminTitle } from "@/server/admin-lang";
import { makeT, tk, type T, type AdminLang } from "@/lib/admin-i18n";
import { PageTitle, Field, Check, I18nFields, Tabs, Pill, Rows, Row } from "@/components/admin/parts";
import { ActionForm, Submit } from "@/components/admin/ui";
import { ImageUrlField } from "@/components/admin/image-url-field";
import { deleteCollection, deleteInstagram, saveBlock, saveCollection, saveInstagram } from "./actions";

export const generateMetadata = adminTitle("Контент");
const TABS = { pages: tk("Страницы"), home: tk("Главная"), collections: tk("Коллекции"), instagram: "Instagram" } as const;
type Tab = keyof typeof TABS;
const PAGES = [["delivery", tk("Доставка и оплата")], ["returns", tk("Обмен и возврат")], ["privacy", tk("Политика конфиденциальности")], ["terms", tk("Публичная оферта")], ["about", tk("О бренде")], ["contacts", tk("Контакты")]] as const;
const HOME = [["home.hero.title", tk("Заголовок главного экрана (если нет баннера)")], ["home.hero.subtitle", tk("Подзаголовок главного экрана")]] as const;

export default async function ContentAdmin({ searchParams }: PageProps<"/admin/content">) {
  await requireStaffPage("content.edit");
  const lang = await getAdminLang();
  const t = makeT(lang);
  const sp = await searchParams;
  const tab: Tab = typeof sp.tab === "string" && sp.tab in TABS ? (sp.tab as Tab) : "pages";
  return (
    <>
      <PageTitle eyebrow={t("Продвижение")} title={t("Контент сайта")} subtitle={t("Тексты страниц, главный экран, коллекции и плитки Instagram. Каждый текст заполняется на трёх языках сайта.")} />
      <Tabs label={t("Разделы")} items={(Object.keys(TABS) as Tab[]).map((k) => ({ href: `/admin/content?tab=${k}`, label: t(TABS[k]), active: k === tab }))} />
      {tab === "pages" && <Pages t={t} />}
      {tab === "home" && <Home t={t} />}
      {tab === "collections" && <Collections t={t} lang={lang} />}
      {tab === "instagram" && <Instagram t={t} />}
    </>
  );
}

async function BlockForm({ t, keyName, label, long, value }: { t: T; keyName: string; label: string; long: boolean; value?: { valueRu: string; valueUz: string; valueEn: string } }) {
  return (
    <ActionForm action={saveBlock} submit={t("Сохранить")}>
      <p className="a-label">{label}</p>
      <input type="hidden" name="key" value={keyName} />
      <I18nFields label={t("Текст")} name="value" textarea={long} values={{ ru: value?.valueRu, uz: value?.valueUz, en: value?.valueEn }} />
      {long && <p className="mt-2 text-xs text-muted">{t("Пустая строка — новый абзац. Абзац, начинающийся с «## », — подзаголовок.")}</p>}
    </ActionForm>
  );
}

async function Pages({ t }: { t: T }) {
  const keys = PAGES.flatMap(([k]) => [`page.${k}.title`, `page.${k}`]);
  const rows = await prisma.contentBlock.findMany({ where: { key: { in: keys } } });
  const get = (k: string) => rows.find((r) => r.key === k);
  return (
    <>
      <p className="mb-6 border-l-2 border-warn bg-warn/5 px-4 py-3 text-sm">{t("Юридические тексты (оферта, политика конфиденциальности, возврат) должен проверить владелец/юрист — шаблоны в базе нужно заменить реальными условиями магазина.")}</p>
      <Rows>
        {PAGES.map(([k, label]) => {
          const filled = Boolean(get(`page.${k}`)?.valueRu);
          return (
            <Row key={k} action={t("Изменить")} summary={<><span className="font-medium">{t(label)}</span><span className="text-xs text-muted">/{k}</span>{!filled && <Pill tone="warn">{t("пусто")}</Pill>}</>}>
              <div className="space-y-8">
                <BlockForm t={t} keyName={`page.${k}.title`} label={t("Заголовок")} long={false} value={get(`page.${k}.title`)} />
                <BlockForm t={t} keyName={`page.${k}`} label={t("Текст страницы")} long value={get(`page.${k}`)} />
              </div>
            </Row>
          );
        })}
      </Rows>
    </>
  );
}

async function Home({ t }: { t: T }) {
  const rows = await prisma.contentBlock.findMany({ where: { key: { in: HOME.map((h) => h[0]) } } });
  return (
    <div className="a-card space-y-8">
      {HOME.map(([key, label]) => <BlockForm key={key} t={t} keyName={key} label={t(label)} long={false} value={rows.find((r) => r.key === key)} />)}
    </div>
  );
}

async function Collections({ t, lang }: { t: T; lang: AdminLang }) {
  const [cols, products] = await Promise.all([
    prisma.collection.findMany({ orderBy: { sortOrder: "asc" }, include: { products: { orderBy: { sortOrder: "asc" }, select: { productId: true } } } }),
    prisma.product.findMany({ where: { status: { not: "ARCHIVED" } }, select: { id: true, nameRu: true, nameUz: true, sku: true }, orderBy: { nameRu: "asc" } }),
  ]);
  const nm = (x: { nameRu: string; nameUz: string }) => (lang === "uz" && x.nameUz) || x.nameRu;
  const fields = (c?: (typeof cols)[number]) => {
    const sel = new Set(c?.products.map((p) => p.productId));
    return (
      <div className="space-y-5">
        <I18nFields label={t("Название")} name="name" required values={c && { ru: c.nameRu, uz: c.nameUz, en: c.nameEn }} />
        <div className="grid gap-4 md:grid-cols-3">
          <Field label={t("Slug (адрес страницы)")} name="slug" defaultValue={c?.slug} placeholder={t("создастся из названия")} />
          <Field label={t("Порядок")} name="sortOrder" type="number" defaultValue={c?.sortOrder ?? 0} />
          <div className="flex items-end pb-2.5"><Check label={t("Показывать на сайте")} name="isActive" defaultChecked={c?.isActive ?? true} /></div>
        </div>
        <ImageUrlField name="imageUrl" label={t("Обложка")} defaultValue={c?.imageUrl} folder="collections" />
        <I18nFields label={t("Описание")} name="description" textarea values={c && { ru: c.descriptionRu, uz: c.descriptionUz, en: c.descriptionEn }} />
        <fieldset>
          <legend className="a-label">{t("Товары коллекции")}</legend>
          <div className="grid max-h-64 gap-x-4 gap-y-1.5 overflow-y-auto border border-line bg-paper p-3 sm:grid-cols-2 xl:grid-cols-3">
            {products.map((p) => <label key={p.id} className="flex items-center gap-2 text-sm"><input type="checkbox" name="productIds[]" value={p.id} defaultChecked={sel.has(p.id)} className="accent-ink" /><span className="truncate">{nm(p)} <span className="text-xs text-muted">{p.sku}</span></span></label>)}
          </div>
        </fieldset>
      </div>
    );
  };
  return (
    <Rows>
      {cols.map((c) => (
        <Row key={c.id} action={t("Изменить")} summary={<><span className="font-medium">{nm(c)}</span><span className="text-xs text-muted">/{c.slug} · {t("товаров: {n}", { n: c.products.length })}</span>{!c.isActive && <Pill tone="muted">{t("скрыта")}</Pill>}</>}>
          <ActionForm action={saveCollection} submit={t("Сохранить")}><input type="hidden" name="id" value={c.id} />{fields(c)}</ActionForm>
          <ActionForm action={deleteCollection} confirm={t("Удалить коллекцию? Товары не удаляются.")} className="mt-6 border-t border-line pt-4"><input type="hidden" name="id" value={c.id} /><Submit label={t("Удалить")} danger /></ActionForm>
        </Row>
      ))}
      <Row open={!cols.length} summary={<span className="text-[12px] font-medium uppercase tracking-[0.14em]">+ {t("Новая коллекция")}</span>}>
        <ActionForm action={saveCollection} submit={t("Создать")} resetOnSuccess>{fields()}</ActionForm>
      </Row>
    </Rows>
  );
}

async function Instagram({ t }: { t: T }) {
  const posts = await prisma.instagramPost.findMany({ orderBy: { sortOrder: "asc" } });
  const grid = "grid flex-1 gap-4 md:grid-cols-[2fr_2fr_90px_auto]";
  return (
    <div className="space-y-4">
      <p className="a-hint max-w-3xl">{t("Плитки блока «Instagram» на главной: загрузите фото и укажите ссылку на пост. Автоматический импорт из Instagram требует Meta API-доступа и не подключён.")}</p>
      {posts.map((p) => (
        <div key={p.id} className="a-card flex flex-wrap items-end gap-3">
          <ActionForm action={saveInstagram} submit={t("Сохранить")} inline className={grid}>
            <input type="hidden" name="id" value={p.id} />
            <ImageUrlField name="imageUrl" label={t("Фото")} defaultValue={p.imageUrl} folder="instagram" />
            <Field label={t("Ссылка на пост")} name="href" defaultValue={p.href} required />
            <Field label={t("Порядок")} name="sortOrder" type="number" defaultValue={p.sortOrder} />
            <div className="pb-2.5"><Check label={t("Показывать")} name="isActive" defaultChecked={p.isActive} /></div>
          </ActionForm>
          <ActionForm action={deleteInstagram} confirm={t("Удалить?")}><input type="hidden" name="id" value={p.id} /><Submit label="✕" danger /></ActionForm>
        </div>
      ))}
      <ActionForm action={saveInstagram} submit={`+ ${t("Добавить")}`} resetOnSuccess className={`a-card ${grid}`}>
        <ImageUrlField name="imageUrl" label={t("Фото")} folder="instagram" />
        <Field label={t("Ссылка на пост")} name="href" required placeholder="https://www.instagram.com/p/..." />
        <Field label={t("Порядок")} name="sortOrder" type="number" defaultValue={0} />
        <div className="pb-2.5"><Check label={t("Показывать")} name="isActive" defaultChecked /></div>
      </ActionForm>
    </div>
  );
}
