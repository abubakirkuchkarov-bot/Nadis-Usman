import Link from "next/link";
import { requireStaffPage } from "@/server/auth/staff";
import { prisma } from "@/server/db";
import { getAdminLang, adminTitle } from "@/server/admin-lang";
import { makeT } from "@/lib/admin-i18n";
import { formatMoney, discountPercent } from "@/lib/format";
import { PageTitle, Empty } from "@/components/admin/parts";
import { ActionForm } from "@/components/admin/ui";
import { applyDiscount } from "./actions";

export const generateMetadata = adminTitle("Скидки");

export default async function DiscountsAdmin() {
  await requireStaffPage("discounts.edit");
  const lang = await getAdminLang();
  const t = makeT(lang);
  const [categories, products] = await Promise.all([
    prisma.category.findMany({ orderBy: { sortOrder: "asc" } }),
    prisma.product.findMany({ where: { status: { not: "ARCHIVED" } }, orderBy: [{ compareAtPrice: { sort: "desc", nulls: "last" } }, { nameRu: "asc" }], select: { id: true, nameRu: true, nameUz: true, sku: true, price: true, compareAtPrice: true } }),
  ]);
  const name = (x: { nameRu: string; nameUz: string }) => (lang === "uz" && x.nameUz) || x.nameRu;
  return (
    <>
      <PageTitle eyebrow={t("Продвижение")} title={t("Скидки")} subtitle={t("Скидка на товар = старая цена (зачёркнутая) + новая цена. Выберите категорию целиком или отметьте товары. Промокоды — в отдельном разделе.")} />
      <ActionForm action={applyDiscount} submit={t("Выполнить")} confirm={t("Изменить цены выбранных товаров?")} className="a-card">
        <div className="mb-6 grid gap-4 border-b border-line pb-6 sm:grid-cols-3">
          <label><span className="a-label">{t("Действие")}</span>
            <select name="mode" className="a-input"><option value="apply">{t("Применить скидку %")}</option><option value="remove">{t("Снять скидку")}</option></select>
          </label>
          <label><span className="a-label">{t("Скидка, %")}</span><input name="percent" type="number" min={1} max={90} className="a-input" /></label>
          <label><span className="a-label">{t("Вся категория")}</span>
            <select name="categoryId" className="a-input"><option value="">{t("— или отметьте товары ниже —")}</option>{categories.map((c) => <option key={c.id} value={c.id}>{name(c)}</option>)}</select>
          </label>
        </div>
        {products.length ? (
          <div className="max-h-[60vh] overflow-y-auto">
            <table className="a-table">
              <thead className="sticky top-0 bg-paper"><tr><th><span className="sr-only">{t("Выбрать")}</span></th><th>{t("Товар")}</th><th>{t("Цена")}</th><th>{t("Старая")}</th><th>{t("Скидка")}</th></tr></thead>
              <tbody>
                {products.map((p) => (
                  <tr key={p.id}>
                    <td className="w-10"><input type="checkbox" name="productIds[]" value={p.id} className="size-4 accent-ink" aria-label={name(p)} /></td>
                    <td><Link href={`/admin/products/${p.id}`} className="underline-offset-4 hover:underline">{name(p)}</Link> <span className="text-xs text-muted">{p.sku}</span></td>
                    <td className="whitespace-nowrap tabular-nums">{formatMoney(p.price, lang)}</td>
                    <td className="whitespace-nowrap tabular-nums text-muted">{p.compareAtPrice ? <span className="line-through">{formatMoney(p.compareAtPrice, lang)}</span> : "—"}</td>
                    <td className="text-sale">{p.compareAtPrice ? `−${discountPercent(p.price, p.compareAtPrice)}%` : ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <Empty text={t("Товаров нет.")} />}
      </ActionForm>
    </>
  );
}
