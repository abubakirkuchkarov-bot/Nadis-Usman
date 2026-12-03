import Link from "next/link";
import { requireStaffPage } from "@/server/auth/staff";
import { getAdminLang, adminTitle } from "@/server/admin-lang";
import { makeT } from "@/lib/admin-i18n";
import { PageTitle } from "@/components/admin/parts";
import { ActionForm } from "@/components/admin/ui";
import { createProduct } from "../actions";
import { ProductFields } from "../product-form";
import { productFormOptions } from "../data";

export const generateMetadata = adminTitle("Новый товар");

export default async function NewProduct() {
  await requireStaffPage("products.edit");
  const lang = await getAdminLang();
  const t = makeT(lang);
  const o = await productFormOptions(lang);
  return (
    <>
      <PageTitle eyebrow={t("Товары")} title={t("Новый товар")} subtitle={t("Заполните основное и выберите цвета и размеры. После создания добавите фото и остатки по каждому варианту.")}>
        <Link href="/admin/products" className="a-btn-ghost">← {t("К списку")}</Link>
      </PageTitle>
      <ActionForm action={createProduct} submit={t("Создать товар")} className="a-card">
        <ProductFields categories={o.categories} colors={o.colors} sizes={o.sizes} showCost />
      </ActionForm>
    </>
  );
}
