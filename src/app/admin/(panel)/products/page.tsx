import Link from "next/link";
import { requireStaffPage } from "@/server/auth/staff";
import { prisma } from "@/server/db";
import { formatMoney } from "@/lib/format";
import { PageTitle, Empty, Pager } from "@/components/admin/parts";
import { primaryImageUrl } from "@/server/media/urls";
import { hasPermission } from "@/server/permissions";
import type { Prisma } from "@/generated/prisma/client";
import { ImportForm } from "./import-form";

export const metadata = { title: "Товары" };
const PER = 40;
const STATUS_LABEL = { DRAFT: "Черновик", ACTIVE: "Активен", ARCHIVED: "Архив" } as const;

export default async function ProductsAdmin({ searchParams }: PageProps<"/admin/products">) {
  const staff = await requireStaffPage("products.view");
  const canEdit = hasPermission(staff.role, "products.edit");
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const status = typeof sp.status === "string" && sp.status in STATUS_LABEL ? (sp.status as keyof typeof STATUS_LABEL) : undefined;
  const categoryId = typeof sp.category === "string" ? sp.category : undefined;
  const page = Math.max(1, Number(sp.page) || 1);
  const where: Prisma.ProductWhereInput = {
    ...(status ? { status } : {}),
    ...(categoryId ? { categoryId } : {}),
    ...(q ? { OR: [{ sku: { contains: q.toUpperCase() } }, { nameRu: { contains: q, mode: "insensitive" } }, { nameUz: { contains: q, mode: "insensitive" } }, { nameEn: { contains: q, mode: "insensitive" } }, { variants: { some: { sku: { contains: q.toUpperCase() } } } }] } : {}),
  };
  const [products, total, categories] = await Promise.all([
    prisma.product.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PER,
      take: PER,
      include: {
        category: { select: { nameRu: true } },
        images: { where: { status: "READY" }, orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }], take: 1 },
        variants: { select: { stock: true, isActive: true } },
      },
    }),
    prisma.product.count({ where }),
    prisma.category.findMany({ orderBy: { sortOrder: "asc" } }),
  ]);
  const params = new URLSearchParams({ ...(q ? { q } : {}), ...(status ? { status } : {}), ...(categoryId ? { category: categoryId } : {}) });
  return (
    <>
      <PageTitle title="Товары" subtitle={`Всего: ${total}`}>
        <a className="a-btn-ghost" href={`/api/admin/exports/products?format=xlsx&${params}`}>Экспорт Excel</a>
        <a className="a-btn-ghost" href={`/api/admin/exports/products?format=csv&${params}`}>Экспорт CSV</a>
        {canEdit && <Link className="a-btn" href="/admin/products/new">+ Новый товар</Link>}
      </PageTitle>

      <form className="mb-4 flex flex-wrap items-end gap-2" action="/admin/products">
        <input name="q" defaultValue={q} placeholder="Название или артикул" className="a-input w-64" />
        <select name="status" defaultValue={status ?? ""} className="a-input w-40">
          <option value="">Все статусы</option>
          {Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select name="category" defaultValue={categoryId ?? ""} className="a-input w-48">
          <option value="">Все категории</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.nameRu}</option>)}
        </select>
        <button className="a-btn-ghost">Найти</button>
      </form>

      {products.length ? (
        <div className="a-card overflow-x-auto p-0">
          <table className="a-table">
            <thead>
              <tr><th></th><th>Товар</th><th>Категория</th><th>Цена</th><th>Остаток</th><th>Статус</th></tr>
            </thead>
            <tbody>
              {products.map((p) => {
                const img = p.images[0] ? primaryImageUrl(p.images[0], 320) : null;
                const stock = p.variants.filter((v) => v.isActive).reduce((s, v) => s + v.stock, 0);
                return (
                  <tr key={p.id}>
                    <td className="w-14">
                      {img ? <img src={img} alt="" className="h-14 w-11 rounded object-cover" /> : <div className="grid h-14 w-11 place-items-center rounded bg-line text-[10px] text-muted">нет фото</div>}
                    </td>
                    <td>
                      <Link href={`/admin/products/${p.id}`} className="font-medium hover:underline">{p.nameRu}</Link>
                      <span className="block text-xs text-muted">{p.sku} · {p.variants.length} вар.</span>
                    </td>
                    <td className="text-muted">{p.category.nameRu}</td>
                    <td className="tabular-nums">
                      {formatMoney(p.price)}
                      {p.compareAtPrice && <span className="block text-xs text-muted line-through">{formatMoney(p.compareAtPrice)}</span>}
                    </td>
                    <td className={`tabular-nums ${stock === 0 ? "text-sale" : ""}`}>{stock}</td>
                    <td><span className={`rounded px-2 py-0.5 text-xs ${p.status === "ACTIVE" ? "bg-emerald-100 text-emerald-900" : p.status === "DRAFT" ? "bg-amber-100 text-amber-900" : "bg-stone-200 text-stone-700"}`}>{STATUS_LABEL[p.status]}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty text={q || status || categoryId ? "Ничего не найдено." : "Товаров пока нет. Создайте первый товар или импортируйте Excel/CSV."} />
      )}
      <Pager page={page} pages={Math.ceil(total / PER)} base={`/admin/products?${params}`} />

      {canEdit && (
        <section className="a-card mt-8">
          <h2 className="text-sm font-semibold">Импорт из Excel / CSV</h2>
          <p className="mt-1 text-xs text-muted">
            Одна строка = один вариант. Колонки: product_sku, name_ru, name_uz, name_en, category_slug, price, compare_at_price, cost_price, status, color_code, size_code, stock, description_ru, description_uz, description_en.
            Существующие артикулы обновляются, новые — создаются. Скачайте экспорт, чтобы получить шаблон.
          </p>
          <ImportForm />
        </section>
      )}
    </>
  );
}
