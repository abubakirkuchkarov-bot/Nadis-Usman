import Link from "next/link";
import { requireStaffPage } from "@/server/auth/staff";
import { prisma } from "@/server/db";
import { formatMoney, discountPercent } from "@/lib/format";
import { PageTitle, Empty } from "@/components/admin/parts";
import { ActionForm } from "@/components/admin/ui";
import { applyDiscount } from "./actions";

export const metadata = { title: "Скидки" };

export default async function DiscountsAdmin() {
  await requireStaffPage("discounts.edit");
  const [categories, products] = await Promise.all([
    prisma.category.findMany({ orderBy: { sortOrder: "asc" } }),
    prisma.product.findMany({ where: { status: { not: "ARCHIVED" } }, orderBy: [{ compareAtPrice: { sort: "desc", nulls: "last" } }, { nameRu: "asc" }], select: { id: true, nameRu: true, sku: true, price: true, compareAtPrice: true } }),
  ]);
  return (
    <>
      <PageTitle title="Скидки" subtitle="Скидка на товар = старая цена (зачёркнутая) + новая цена. Промокоды — в отдельном разделе." />
      <ActionForm action={applyDiscount} submit="Выполнить" confirm="Изменить цены выбранных товаров?" className="a-card">
        <div className="mb-4 flex flex-wrap items-end gap-3">
          <label><span className="a-label">Действие</span>
            <select name="mode" className="a-input w-52"><option value="apply">Применить скидку %</option><option value="remove">Снять скидку</option></select>
          </label>
          <label><span className="a-label">Скидка, %</span><input name="percent" type="number" min={1} max={90} className="a-input w-28" /></label>
          <label><span className="a-label">Вся категория</span>
            <select name="categoryId" className="a-input w-56"><option value="">— или отметьте товары ниже —</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.nameRu}</option>)}</select>
          </label>
        </div>
        {products.length ? (
          <div className="max-h-[60vh] overflow-y-auto">
            <table className="a-table">
              <thead><tr><th></th><th>Товар</th><th>Цена</th><th>Старая</th><th>Скидка</th></tr></thead>
              <tbody>
                {products.map((p) => (
                  <tr key={p.id}>
                    <td><input type="checkbox" name="productIds[]" value={p.id} className="size-4 accent-ink" aria-label={p.nameRu} /></td>
                    <td><Link href={`/admin/products/${p.id}`} className="hover:underline">{p.nameRu}</Link> <span className="text-xs text-muted">{p.sku}</span></td>
                    <td className="tabular-nums">{formatMoney(p.price)}</td>
                    <td className="tabular-nums text-muted">{p.compareAtPrice ? formatMoney(p.compareAtPrice) : "—"}</td>
                    <td className="text-sale">{p.compareAtPrice ? `−${discountPercent(p.price, p.compareAtPrice)}%` : ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <Empty text="Товаров нет." />}
      </ActionForm>
    </>
  );
}
