import Link from "next/link";
import { requireStaffPage } from "@/server/auth/staff";
import { getAdminLang, adminTitle } from "@/server/admin-lang";
import { makeT } from "@/lib/admin-i18n";
import { PageTitle } from "@/components/admin/parts";
import { NewProductForm } from "@/components/admin/new-product-form";
import { getSetting } from "@/server/settings";
import { createProduct } from "../actions";
import { ProductFields } from "../product-form";
import { nextSkuByCategory, productFormOptions } from "../data";

export const generateMetadata = adminTitle("Новый товар");

export default async function NewProduct() {
  await requireStaffPage("products.edit");
  const lang = await getAdminLang();
  const t = makeT(lang);
  const [o, maxMb, nextSku] = await Promise.all([productFormOptions(lang), getSetting("uploads.maxFileMb"), nextSkuByCategory()]);
  return (
    <>
      <PageTitle eyebrow={t("Товары")} title={t("Новый товар")} subtitle={t("Добавьте фото, заполните основное, выберите цвета и размеры. После создания укажите, сколько штук есть в наличии.")}>
        <Link href="/admin/products" className="a-btn-ghost">← {t("К списку")}</Link>
      </PageTitle>
      <NewProductForm action={createProduct} nextSku={nextSku} maxMb={Number(process.env.MAX_UPLOAD_MB) || maxMb}>
        <ProductFields categories={o.categories} colors={o.colors} sizes={o.sizes} showCost />
      </NewProductForm>
    </>
  );
}
