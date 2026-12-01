import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaffPage } from "@/server/auth/staff";
import { prisma } from "@/server/db";
import { hasPermission } from "@/server/permissions";
import { PageTitle } from "@/components/admin/parts";
import { ActionForm, Submit } from "@/components/admin/ui";
import { ImageManager } from "@/components/admin/image-manager";
import { getSetting } from "@/server/settings";
import { formatMoney } from "@/lib/format";
import { addVariants, deleteProduct, deleteVariant, saveRecommendations, saveVariants, updateProduct } from "../actions";
import { ProductFields, VariantPicker } from "../product-form";
import { productFormOptions } from "../data";

export const metadata = { title: "Товар" };

export default async function EditProduct({ params, searchParams }: PageProps<"/admin/products/[id]">) {
  const staff = await requireStaffPage("products.view");
  const { id } = await params;
  const sp = await searchParams;
  const p = await prisma.product.findUnique({
    where: { id },
    include: {
      variants: { include: { color: true, size: true, _count: { select: { stockAlerts: { where: { notifiedAt: null } } } } }, orderBy: [{ color: { sortOrder: "asc" } }, { size: { sortOrder: "asc" } }] },
      recommendations: { select: { recommendedId: true } },
    },
  });
  if (!p) notFound();
  const canEdit = hasPermission(staff.role, "products.edit");
  const canStock = hasPermission(staff.role, "inventory.edit");
  const [o, maxMb, others] = await Promise.all([
    productFormOptions(),
    getSetting("uploads.maxFileMb"),
    prisma.product.findMany({ where: { id: { not: id }, status: { not: "ARCHIVED" } }, select: { id: true, nameRu: true, sku: true }, orderBy: { nameRu: "asc" }, take: 500 }),
  ]);
  const usedColorIds = [...new Set(p.variants.map((v) => v.colorId))];
  const colorsForImages = o.colors.filter((c) => usedColorIds.includes(c.id)).map((c) => ({ id: c.id, name: c.label, hex: c.hint }));
  const recIds = new Set(p.recommendations.map((r) => r.recommendedId));
  const totalStock = p.variants.reduce((s, v) => s + (v.isActive ? v.stock : 0), 0);

  return (
    <>
      <PageTitle title={p.nameRu} subtitle={`${p.sku} · вариантов: ${p.variants.length} · на складе: ${totalStock} шт.`}>
        <Link href="/admin/products" className="a-btn-ghost">← К списку</Link>
        {p.status === "ACTIVE" && <a href={`/ru/p/${p.slug}`} target="_blank" className="a-btn-ghost">Открыть на сайте ↗</a>}
      </PageTitle>
      {sp.created && <p className="mb-4 rounded-md bg-ok/10 p-3 text-sm text-ok">Товар создан. Теперь загрузите фото и укажите остатки.</p>}

      <section className="a-card mb-6">
        <h2 className="mb-4 text-sm font-semibold">Фото</h2>
        <ImageManager productId={p.id} colors={colorsForImages} maxMb={Number(process.env.MAX_UPLOAD_MB) || maxMb} canEdit={canEdit} />
      </section>

      <section className="a-card mb-6 overflow-x-auto">
        <h2 className="mb-4 text-sm font-semibold">Варианты и остатки</h2>
        {p.variants.length ? (
          <>
            <ActionForm action={saveVariants} submit={canStock ? "Сохранить остатки и цены" : undefined}>
              <input type="hidden" name="id" value={p.id} />
              <table className="a-table">
                <thead>
                  <tr><th>Цвет</th><th>Размер</th><th>SKU варианта</th><th>Остаток</th><th>Своя цена</th><th>Активен</th><th>Ждут</th>{canEdit && <th></th>}</tr>
                </thead>
                <tbody>
                  {p.variants.map((v) => (
                    <tr key={v.id} className={v.isActive ? "" : "opacity-50"}>
                      <td><span className="mr-2 inline-block size-3 rounded-full border border-line align-middle" style={{ background: v.color.hex }} />{v.color.nameRu}</td>
                      <td>{v.size.code}</td>
                      <td className="font-mono text-xs">{v.sku}</td>
                      <td>
                        {canStock ? <input name={`stock_${v.id}`} type="number" min={0} defaultValue={v.stock} className="a-input w-24" aria-label={`Остаток ${v.sku}`} /> : <span className={v.stock === 0 ? "text-sale" : ""}>{v.stock}</span>}
                      </td>
                      <td>
                        {canStock ? <input name={`price_${v.id}`} type="number" min={1} defaultValue={v.priceOverride ?? ""} placeholder={formatMoney(p.price)} className="a-input w-32" aria-label={`Цена ${v.sku}`} /> : v.priceOverride ? formatMoney(v.priceOverride) : "—"}
                      </td>
                      <td>{canStock ? <input type="checkbox" name={`active_${v.id}`} defaultChecked={v.isActive} className="size-4 accent-ink" aria-label="Активен" /> : v.isActive ? "да" : "нет"}</td>
                      <td className="text-xs text-muted">{v._count.stockAlerts || ""}</td>
                      {canEdit && (
                        <td><button form={`del-${v.id}`} className="text-xs text-sale underline">Удалить</button></td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-2 text-xs text-muted">Изменение остатка записывается в журнал склада. «Своя цена» — если вариант стоит иначе, чем товар. «Ждут» — подписки «Сообщить о поступлении».</p>
            </ActionForm>
            {canEdit && p.variants.map((v) => (
              <ActionForm key={v.id} id={`del-${v.id}`} action={deleteVariant} confirm={`Удалить вариант ${v.sku}?`} className="hidden">
                <input type="hidden" name="variantId" value={v.id} />
              </ActionForm>
            ))}
          </>
        ) : (
          <p className="text-sm text-muted">Вариантов нет — добавьте цвета и размеры ниже.</p>
        )}
        {canEdit && (
          <details className="mt-5 rounded-md border border-line p-3">
            <summary className="cursor-pointer text-sm font-medium">Добавить цвета / размеры</summary>
            <ActionForm action={addVariants} submit="Добавить варианты" className="mt-3">
              <input type="hidden" name="id" value={p.id} />
              <VariantPicker colors={o.colors} sizes={o.sizes} />
              <p className="mt-2 text-xs text-muted">Создаются все недостающие сочетания выбранных цветов и размеров с остатком 0.</p>
            </ActionForm>
          </details>
        )}
      </section>

      {canEdit ? (
        <ActionForm action={updateProduct} submit="Сохранить товар" className="a-card mb-6">
          <h2 className="mb-4 text-sm font-semibold">Основное</h2>
          <ProductFields p={p} categories={o.categories} showCost />
        </ActionForm>
      ) : (
        <section className="a-card mb-6 text-sm">
          <p>Цена: {formatMoney(p.price)}{p.compareAtPrice ? ` (было ${formatMoney(p.compareAtPrice)})` : ""}</p>
          <p className="mt-2 whitespace-pre-line text-muted">{p.descriptionRu}</p>
        </section>
      )}

      {canEdit && (
        <>
          <ActionForm action={saveRecommendations} submit="Сохранить рекомендации" className="a-card mb-6">
            <h2 className="mb-1 text-sm font-semibold">«С этим покупают» / рекомендации</h2>
            <p className="mb-3 text-xs text-muted">Если не выбрано — на сайте показываются товары из той же категории.</p>
            <input type="hidden" name="id" value={p.id} />
            <div className="grid max-h-72 gap-1 overflow-y-auto sm:grid-cols-2 xl:grid-cols-3">
              {others.map((x) => (
                <label key={x.id} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" name="recommended[]" value={x.id} defaultChecked={recIds.has(x.id)} className="accent-ink" />
                  <span className="truncate">{x.nameRu} <span className="text-xs text-muted">{x.sku}</span></span>
                </label>
              ))}
            </div>
          </ActionForm>

          <ActionForm action={deleteProduct} confirm="Удалить товар? Если он уже есть в заказах, он будет перенесён в архив." className="a-card border-sale/40">
            <input type="hidden" name="id" value={p.id} />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted">Удаление товара. Товары из заказов не удаляются, а архивируются (история заказов сохраняется).</p>
              <Submit label="Удалить товар" danger />
            </div>
          </ActionForm>
        </>
      )}
    </>
  );
}
