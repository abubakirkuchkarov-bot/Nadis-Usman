import Link from "next/link";
import { requireStaffPage } from "@/server/auth/staff";
import { PageTitle } from "@/components/admin/parts";
import { ActionForm } from "@/components/admin/ui";
import { createProduct } from "../actions";
import { ProductFields } from "../product-form";
import { productFormOptions } from "../data";

export const metadata = { title: "Новый товар" };

export default async function NewProduct() {
  await requireStaffPage("products.edit");
  const o = await productFormOptions();
  return (
    <>
      <PageTitle title="Новый товар" subtitle="После создания добавите фото и остатки по каждому варианту.">
        <Link href="/admin/products" className="a-btn-ghost">← К списку</Link>
      </PageTitle>
      <ActionForm action={createProduct} submit="Создать товар" className="a-card">
        <ProductFields categories={o.categories} colors={o.colors} sizes={o.sizes} showCost />
      </ActionForm>
    </>
  );
}
