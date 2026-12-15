import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaffPage } from "@/server/auth/staff";
import { prisma } from "@/server/db";
import { hasPermission } from "@/server/permissions";
import { getAdminLang, adminTitle } from "@/server/admin-lang";
import { makeT } from "@/lib/admin-i18n";
import { PageTitle } from "@/components/admin/parts";
import { ActionForm, Submit } from "@/components/admin/ui";
import { ImageManager } from "@/components/admin/image-manager";
import { getSetting } from "@/server/settings";
import { formatMoney } from "@/lib/format";
import { addVariants, deleteProduct, deleteVariant, saveRecommendations, saveVariants, updateProduct } from "../actions";
import { ProductFields, VariantPicker } from "../product-form";
import { productFormOptions } from "../data";

export const generateMetadata = adminTitle("Товар");

function Section({ title, hint, children, className = "" }: { title: string; hint?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`a-card mb-6 ${className}`}>
      <h2 className="a-h2">{title}</h2>
      {hint && <p className="a-hint mt-1 max-w-3xl">{hint}</p>}
      <div className="mt-5">{children}</div>
    </section>
  );
}

export default async function EditProduct({ params, searchParams }: PageProps<"/admin/products/[id]">) {
  const staff = await requireStaffPage("products.view");
  const lang = await getAdminLang();
  const t = makeT(lang);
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
    productFormOptions(lang),
    getSetting("uploads.maxFileMb"),
    prisma.product.findMany({ where: { id: { not: id }, status: { not: "ARCHIVED" } }, select: { id: true, nameRu: true, nameUz: true, sku: true }, orderBy: { nameRu: "asc" }, take: 500 }),
  ]);
  const name = (x: { nameRu: string; nameUz: string }) => (lang === "uz" && x.nameUz) || x.nameRu;
  const usedColorIds = [...new Set(p.variants.map((v) => v.colorId))];
  const colorsForImages = o.colors.filter((c) => usedColorIds.includes(c.id)).map((c) => ({ id: c.id, name: c.label, hex: c.hint }));
  const recIds = new Set(p.recommendations.map((r) => r.recommendedId));
  const totalStock = p.variants.reduce((s, v) => s + (v.isActive ? v.stock : 0), 0);

  return (
    <>
      <PageTitle eyebrow={t("Товары")} title={name(p)} subtitle={`${p.sku} · ${t("вариантов: {n}", { n: p.variants.length })} · ${t("на складе: {n} шт.", { n: totalStock })}`}>
        <Link href="/admin/products" className="a-btn-ghost">← {t("К списку")}</Link>
        {p.status === "ACTIVE" && <a href={`/${lang}/p/${p.slug}`} target="_blank" rel="noopener" className="a-btn-ghost">{t("Открыть на сайте")} ↗</a>}
      </PageTitle>
      {sp.created && <p className="mb-6 border border-ok/30 bg-ok/5 px-4 py-3 text-sm text-ok">{t("Товар создан. Теперь укажите остатки: сколько штук каждого размера есть в наличии.")}</p>}
      {Number(sp.photosFailed) > 0 && <p className="mb-6 border border-sale/30 bg-sale/5 px-4 py-3 text-sm text-sale">{t("Не загрузилось фото: {n}. Добавьте их ещё раз в блоке «Фото».", { n: Number(sp.photosFailed) })}</p>}

      <Section title={t("Фото")} hint={t("Перетащите фото сюда. Порядок меняется перетаскиванием, первое фото — главное. Фото можно привязать к цвету.")}>
        <ImageManager productId={p.id} colors={colorsForImages} maxMb={Number(process.env.MAX_UPLOAD_MB) || maxMb} canEdit={canEdit} />
      </Section>

      <Section title={t("Варианты и остатки")} hint={t("Изменение остатка записывается в журнал склада. «Своя цена» — если вариант стоит иначе, чем товар. «Ждут» — подписки «Сообщить о поступлении».")} className="overflow-x-auto">
        {p.variants.length ? (
          <>
            <ActionForm action={saveVariants} submit={canStock ? t("Сохранить остатки и цены") : undefined}>
              <input type="hidden" name="id" value={p.id} />
              <table className="a-table">
                <thead>
                  <tr><th>{t("Цвет")}</th><th>{t("Размер")}</th><th>{t("SKU варианта")}</th><th>{t("Остаток")}</th><th>{t("Своя цена")}</th><th>{t("Активен")}</th><th>{t("Ждут")}</th>{canEdit && <th><span className="sr-only">{t("Удалить")}</span></th>}</tr>
                </thead>
                <tbody>
                  {p.variants.map((v) => (
                    <tr key={v.id} className={v.isActive ? "" : "opacity-50"}>
                      <td className="whitespace-nowrap"><span className="mr-2 inline-block size-3 rounded-full border border-line align-middle" style={{ background: v.color.hex }} />{name(v.color)}</td>
                      <td>{v.size.code}</td>
                      <td className="font-mono text-xs">{v.sku}</td>
                      <td>
                        {canStock ? <input name={`stock_${v.id}`} type="number" min={0} defaultValue={v.stock} className="a-input w-24" aria-label={`${t("Остаток")} ${v.sku}`} /> : <span className={v.stock === 0 ? "text-sale" : ""}>{v.stock}</span>}
                      </td>
                      <td>
                        {canStock ? <input name={`price_${v.id}`} type="number" min={1} defaultValue={v.priceOverride ?? ""} placeholder={formatMoney(p.price, lang)} className="a-input w-36" aria-label={`${t("Цена")} ${v.sku}`} /> : v.priceOverride ? formatMoney(v.priceOverride, lang) : "—"}
                      </td>
                      <td>{canStock ? <input type="checkbox" name={`active_${v.id}`} defaultChecked={v.isActive} className="size-4 accent-ink" aria-label={t("Активен")} /> : v.isActive ? t("да") : t("нет")}</td>
                      <td className="text-xs text-muted">{v._count.stockAlerts || ""}</td>
                      {canEdit && (
                        <td><button form={`del-${v.id}`} className="text-[11px] uppercase tracking-[0.12em] text-sale underline-offset-4 hover:underline">{t("Удалить")}</button></td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </ActionForm>
            {canEdit && p.variants.map((v) => (
              <ActionForm key={v.id} id={`del-${v.id}`} action={deleteVariant} confirm={t("Удалить вариант {sku}?", { sku: v.sku })} className="hidden">
                <input type="hidden" name="variantId" value={v.id} />
              </ActionForm>
            ))}
          </>
        ) : (
          <p className="text-sm text-muted">{t("Вариантов нет — добавьте цвета и размеры ниже.")}</p>
        )}
        {canEdit && (
          <details className="mt-6 border border-line p-4">
            <summary className="cursor-pointer text-[11.5px] font-medium uppercase tracking-[0.14em]">+ {t("Добавить цвета / размеры")}</summary>
            <ActionForm action={addVariants} submit={t("Добавить варианты")} className="mt-4">
              <input type="hidden" name="id" value={p.id} />
              <VariantPicker colors={o.colors} sizes={o.sizes} />
              <p className="mt-3 text-xs text-muted">{t("Создаются все недостающие сочетания выбранных цветов и размеров с остатком 0.")}</p>
            </ActionForm>
          </details>
        )}
      </Section>

      {canEdit ? (
        <ActionForm action={updateProduct} submit={t("Сохранить товар")} className="a-card mb-6">
          <h2 className="a-h2 mb-6">{t("Карточка товара")}</h2>
          <ProductFields p={p} categories={o.categories} showCost />
        </ActionForm>
      ) : (
        <section className="a-card mb-6 text-sm">
          <p>{t("Цена")}: {formatMoney(p.price, lang)}{p.compareAtPrice ? ` (${t("было")} ${formatMoney(p.compareAtPrice, lang)})` : ""}</p>
          <p className="mt-2 whitespace-pre-line text-muted">{(lang === "uz" && p.descriptionUz) || p.descriptionRu}</p>
        </section>
      )}

      {canEdit && (
        <>
          <ActionForm action={saveRecommendations} submit={t("Сохранить рекомендации")} className="a-card mb-6">
            <h2 className="a-h2">{t("«С этим покупают»")}</h2>
            <p className="a-hint mb-5 mt-1">{t("Если не выбрано — на сайте показываются товары из той же категории.")}</p>
            <input type="hidden" name="id" value={p.id} />
            <div className="grid max-h-72 gap-x-4 gap-y-1.5 overflow-y-auto sm:grid-cols-2 xl:grid-cols-3">
              {others.map((x) => (
                <label key={x.id} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" name="recommended[]" value={x.id} defaultChecked={recIds.has(x.id)} className="accent-ink" />
                  <span className="truncate">{name(x)} <span className="text-xs text-muted">{x.sku}</span></span>
                </label>
              ))}
            </div>
          </ActionForm>

          <ActionForm action={deleteProduct} confirm={t("Удалить товар? Если он уже есть в заказах, он будет перенесён в архив.")} className="a-card border-sale/30">
            <input type="hidden" name="id" value={p.id} />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="max-w-2xl text-sm text-muted">{t("Удаление товара. Товары из заказов не удаляются, а архивируются — история заказов сохраняется.")}</p>
              <Submit label={t("Удалить товар")} danger />
            </div>
          </ActionForm>
        </>
      )}
    </>
  );
}
