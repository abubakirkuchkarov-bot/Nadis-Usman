import Link from "next/link";
import { requireStaffPage } from "@/server/auth/staff";
import { prisma } from "@/server/db";
import { getAdminLang, adminTitle } from "@/server/admin-lang";
import { makeT, tk } from "@/lib/admin-i18n";
import { formatMoney } from "@/lib/format";
import { PageTitle, Empty, Pager, Pill, Tabs } from "@/components/admin/parts";
import { primaryImageUrl } from "@/server/media/urls";
import { hasPermission } from "@/server/permissions";
import type { Prisma } from "@/generated/prisma/client";
import { ImportForm } from "./import-form";

export const generateMetadata = adminTitle("Товары");
const PER = 40;
const PRODUCT_STATUS_LABEL = { DRAFT: tk("Черновик"), ACTIVE: tk("Активен"), ARCHIVED: tk("Архив") } as const;
const STATUS_TONE = { DRAFT: "warn", ACTIVE: "ok", ARCHIVED: "muted" } as const;

export default async function ProductsAdmin({ searchParams }: PageProps<"/admin/products">) {
  const staff = await requireStaffPage("products.view");
  const lang = await getAdminLang();
  const t = makeT(lang);
  const canEdit = hasPermission(staff.role, "products.edit");
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const status = typeof sp.status === "string" && sp.status in PRODUCT_STATUS_LABEL ? (sp.status as keyof typeof PRODUCT_STATUS_LABEL) : undefined;
  const categoryId = typeof sp.category === "string" && sp.category ? sp.category : undefined;
  const page = Math.max(1, Number(sp.page) || 1);
  const where: Prisma.ProductWhereInput = {
    ...(status ? { status } : {}),
    ...(categoryId ? { categoryId } : {}),
    ...(q ? { OR: [{ sku: { contains: q.toUpperCase() } }, { nameRu: { contains: q, mode: "insensitive" } }, { nameUz: { contains: q, mode: "insensitive" } }, { nameEn: { contains: q, mode: "insensitive" } }, { variants: { some: { sku: { contains: q.toUpperCase() } } } }] } : {}),
  };
  const [products, total, categories, counts] = await Promise.all([
    prisma.product.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PER,
      take: PER,
      include: {
        category: { select: { nameRu: true, nameUz: true } },
        images: { where: { status: "READY" }, orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }], take: 1 },
        variants: { select: { stock: true, isActive: true } },
      },
    }),
    prisma.product.count({ where }),
    prisma.category.findMany({ orderBy: { sortOrder: "asc" } }),
    prisma.product.groupBy({ by: ["status"], _count: true }),
  ]);
  const name = (x: { nameRu: string; nameUz: string }) => (lang === "uz" && x.nameUz) || x.nameRu;
  const params = new URLSearchParams({ ...(q ? { q } : {}), ...(status ? { status } : {}), ...(categoryId ? { category: categoryId } : {}) });
  const tabHref = (s?: string) => `/admin/products?${new URLSearchParams({ ...(q ? { q } : {}), ...(s ? { status: s } : {}), ...(categoryId ? { category: categoryId } : {}) })}`;
  const countOf = (s: string) => counts.find((c) => c.status === s)?._count ?? 0;
  return (
    <>
      <PageTitle eyebrow={t("Каталог")} title={t("Товары")} subtitle={t("Карточки товаров с вариантами по цвету и размеру. У каждого варианта свой артикул и остаток.")}>
        <a className="a-btn-ghost" href={`/api/admin/exports/products?format=xlsx&${params}`}>{t("Экспорт Excel")}</a>
        <a className="a-btn-ghost" href={`/api/admin/exports/products?format=csv&${params}`}>CSV</a>
        {canEdit && <Link className="a-btn" href="/admin/products/new">+ {t("Новый товар")}</Link>}
      </PageTitle>

      <Tabs
        label={t("Фильтр по статусу")}
        items={[
          { href: tabHref(), label: t("Все"), count: counts.reduce((n, c) => n + c._count, 0), active: !status },
          ...(Object.keys(PRODUCT_STATUS_LABEL) as (keyof typeof PRODUCT_STATUS_LABEL)[]).map((s) => ({ href: tabHref(s), label: t(PRODUCT_STATUS_LABEL[s]), count: countOf(s), active: status === s })),
        ]}
      />

      <form className="mb-6 flex flex-wrap items-end gap-2" action="/admin/products" role="search">
        {status && <input type="hidden" name="status" value={status} />}
        <input name="q" defaultValue={q} placeholder={t("Название или артикул")} aria-label={t("Название или артикул")} className="a-input w-72 max-w-full" />
        <select name="category" defaultValue={categoryId ?? ""} className="a-input w-56 max-w-full" aria-label={t("Категория")}>
          <option value="">{t("Все категории")}</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{name(c)}</option>)}
        </select>
        <button className="a-btn-ghost">{t("Найти")}</button>
      </form>

      {products.length ? (
        <div className="a-card overflow-x-auto p-0 pt-4">
          <table className="a-table">
            <thead>
              <tr><th><span className="sr-only">{t("Фото")}</span></th><th>{t("Товар")}</th><th>{t("Категория")}</th><th>{t("Цена")}</th><th>{t("Остаток")}</th><th>{t("Статус")}</th></tr>
            </thead>
            <tbody>
              {products.map((p) => {
                const img = p.images[0] ? primaryImageUrl(p.images[0], 320) : null;
                const stock = p.variants.filter((v) => v.isActive).reduce((s, v) => s + v.stock, 0);
                return (
                  <tr key={p.id}>
                    <td className="w-16">
                      {img ? <img src={img} alt="" className="h-16 w-12 object-cover" /> : <div className="grid h-16 w-12 place-items-center bg-milk px-1 text-center text-[9px] uppercase leading-tight tracking-wider text-muted">{t("нет фото")}</div>}
                    </td>
                    <td>
                      <Link href={`/admin/products/${p.id}`} className="font-medium underline-offset-4 hover:underline">{name(p)}</Link>
                      <span className="block text-xs text-muted">{p.sku} · {t("{n} вар.", { n: p.variants.length })}</span>
                    </td>
                    <td className="text-muted">{name(p.category)}</td>
                    <td className="whitespace-nowrap tabular-nums">
                      {formatMoney(p.price, lang)}
                      {p.compareAtPrice && <span className="block text-xs text-muted line-through">{formatMoney(p.compareAtPrice, lang)}</span>}
                    </td>
                    <td className={`tabular-nums ${stock === 0 ? "text-sale" : ""}`}>{stock}</td>
                    <td><Pill tone={STATUS_TONE[p.status]}>{t(PRODUCT_STATUS_LABEL[p.status])}</Pill></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="border-t border-line px-3 py-3 text-xs text-muted">{t("Найдено: {n}", { n: total })}</p>
        </div>
      ) : (
        <Empty text={q || status || categoryId ? t("Ничего не найдено.") : t("Товаров пока нет. Создайте первый товар или импортируйте Excel/CSV.")} />
      )}
      <Pager page={page} pages={Math.ceil(total / PER)} base={`/admin/products?${params}`} />

      {canEdit && (
        <section className="a-card mt-10">
          <h2 className="a-h2">{t("Импорт из Excel / CSV")}</h2>
          <p className="a-hint mt-2 max-w-3xl">
            {t("Одна строка = один вариант. Существующие артикулы обновляются, новые — создаются. Файл сначала проверяется целиком: при ошибке ничего не меняется. Скачайте экспорт, чтобы получить шаблон.")}
          </p>
          <p className="mt-2 text-xs text-muted">product_sku, name_ru, name_uz, name_en, category_slug, price, compare_at_price, cost_price, status, color_code, size_code, stock, description_ru, description_uz, description_en</p>
          <ImportForm />
        </section>
      )}
    </>
  );
}
