"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { adminAction, toResult, zf, type ActionResult } from "@/server/admin-action";
import { requireStaff, clientIp } from "@/server/auth/staff";
import { audit } from "@/server/audit";
import { importRows, parseCsv, parseXlsx } from "@/server/products-io";
import { prisma } from "@/server/db";
import { normalizeSku, slugify, variantSku, PRODUCT_SKU_RE } from "@/lib/sku";
import { setStock } from "@/server/inventory";
import { AppError } from "@/server/errors";
import { notifyBackInStock } from "@/server/marketing";

const i18n = (name: string, required = false) => ({
  [`${name}Ru`]: required ? zf.req(5000) : zf.str(5000),
  [`${name}Uz`]: zf.str(5000),
  [`${name}En`]: zf.str(5000),
});

const productSchema = z.object({
  id: z.string().optional(),
  sku: zf.req(40).transform(normalizeSku).refine((s) => PRODUCT_SKU_RE.test(s), "Формат артикула: NDS-DR-001"),
  slug: zf.str(90),
  categoryId: zf.req(40),
  price: zf.int(1),
  compareAtPrice: zf.optInt(),
  costPrice: zf.optInt(),
  status: z.enum(["DRAFT", "ACTIVE", "ARCHIVED"]),
  isNew: zf.bool(),
  isBestseller: zf.bool(),
  ...i18n("name", true),
  ...i18n("description"),
  ...i18n("seoTitle"),
  ...i18n("seoDescription"),
  colors: zf.ids(),
  sizes: zf.ids(),
});

async function uniqueSlug(base: string, exceptId?: string) {
  let slug = slugify(base) || "product";
  for (let n = 2; ; n++) {
    const hit = await prisma.product.findUnique({ where: { slug } });
    if (!hit || hit.id === exceptId) return slug;
    slug = `${slugify(base)}-${n}`;
  }
}

function productData(i: z.output<typeof productSchema>) {
  const s = i as Record<string, unknown>;
  const pick = (k: string) => String(s[k] ?? "");
  return {
    sku: i.sku,
    categoryId: i.categoryId,
    price: i.price,
    compareAtPrice: i.compareAtPrice && i.compareAtPrice > i.price ? i.compareAtPrice : null,
    costPrice: i.costPrice,
    status: i.status,
    isNew: i.isNew,
    isBestseller: i.isBestseller,
    nameRu: pick("nameRu"), nameUz: pick("nameUz"), nameEn: pick("nameEn"),
    descriptionRu: pick("descriptionRu"), descriptionUz: pick("descriptionUz"), descriptionEn: pick("descriptionEn"),
    seoTitleRu: pick("seoTitleRu"), seoTitleUz: pick("seoTitleUz"), seoTitleEn: pick("seoTitleEn"),
    seoDescriptionRu: pick("seoDescriptionRu"), seoDescriptionUz: pick("seoDescriptionUz"), seoDescriptionEn: pick("seoDescriptionEn"),
  };
}

/** Creates the product and the full colour × size variant matrix (stock 0, each with its own SKU). */
export const createProduct = adminAction(
  "products.edit",
  productSchema,
  async (i) => {
    const s = i as Record<string, unknown>;
    const colors = await prisma.color.findMany({ where: { id: { in: i.colors } } });
    const sizes = await prisma.size.findMany({ where: { id: { in: i.sizes } } });
    if (!colors.length || !sizes.length) throw new AppError("Выберите хотя бы один цвет и один размер", 422);
    const slug = await uniqueSlug(i.slug || String(s.nameEn || s.nameRu));
    const p = await prisma.product.create({
      data: {
        ...productData(i),
        slug,
        publishedAt: i.status === "ACTIVE" ? new Date() : null,
        variants: { create: colors.flatMap((c) => sizes.map((z) => ({ sku: variantSku(i.sku, c.code, z.code), colorId: c.id, sizeId: z.id, stock: 0 }))) },
      },
    });
    revalidatePath("/admin/products");
    return { ok: true, message: "Товар создан", redirect: `/admin/products/${p.id}?created=1` };
  },
  { action: "product.create", entity: "Product" },
);

export const updateProduct = adminAction(
  "products.edit",
  productSchema.extend({ id: z.string() }),
  async (i) => {
    const before = await prisma.product.findUniqueOrThrow({ where: { id: i.id } });
    const slug = i.slug ? await uniqueSlug(i.slug, i.id) : before.slug;
    await prisma.$transaction(async (tx) => {
      await tx.product.update({
        where: { id: i.id },
        data: { ...productData(i), slug, publishedAt: i.status === "ACTIVE" && !before.publishedAt ? new Date() : before.publishedAt },
      });
      // Keep variant SKUs in sync when the product SKU changes.
      if (before.sku !== i.sku) {
        const vs = await tx.productVariant.findMany({ where: { productId: i.id }, include: { color: true, size: true } });
        for (const v of vs) await tx.productVariant.update({ where: { id: v.id }, data: { sku: variantSku(i.sku, v.color.code, v.size.code) } });
      }
    });
    revalidatePath(`/admin/products/${i.id}`);
    return { ok: true, message: "Сохранено" };
  },
  { action: "product.update", entity: "Product" },
);

/** Adds missing colour × size combinations (existing variants and stock are kept). */
export const addVariants = adminAction(
  "products.edit",
  z.object({ id: z.string(), colors: zf.ids(), sizes: zf.ids() }),
  async (i) => {
    const p = await prisma.product.findUniqueOrThrow({ where: { id: i.id } });
    const colors = await prisma.color.findMany({ where: { id: { in: i.colors } } });
    const sizes = await prisma.size.findMany({ where: { id: { in: i.sizes } } });
    const res = await prisma.productVariant.createMany({
      data: colors.flatMap((c) => sizes.map((z) => ({ productId: p.id, sku: variantSku(p.sku, c.code, z.code), colorId: c.id, sizeId: z.id, stock: 0 }))),
      skipDuplicates: true,
    });
    return { ok: true, message: `Добавлено вариантов: ${res.count}` };
  },
  { action: "product.variants_add", entity: "Product" },
);

/** Saves the whole variant table: stock (as inventory adjustments), price overrides and activity. */
export const saveVariants = adminAction(
  "inventory.edit",
  z.object({ id: z.string() }).passthrough(),
  async (i, staff) => {
    const raw = i as Record<string, unknown>;
    const variants = await prisma.productVariant.findMany({ where: { productId: i.id } });
    let changed = 0;
    for (const v of variants) {
      const stock = raw[`stock_${v.id}`];
      const price = raw[`price_${v.id}`];
      const active = raw[`active_${v.id}`] === "on";
      if (stock !== undefined) {
        const n = Number(stock);
        if (!Number.isInteger(n) || n < 0) throw new AppError(`Неверный остаток для ${v.sku}`, 422);
        if (n !== v.stock) {
          await setStock(v.id, n, staff.id, "Правка в карточке товара", n > v.stock ? "RESTOCK" : "ADJUSTMENT");
          if (v.stock === 0 && n > 0) await notifyBackInStock(v.id);
          changed++;
        }
      }
      const po = price === "" || price === undefined ? null : Number(price);
      if (po !== null && (!Number.isInteger(po) || po <= 0)) throw new AppError(`Неверная цена для ${v.sku}`, 422);
      if (po !== v.priceOverride || active !== v.isActive) {
        await prisma.productVariant.update({ where: { id: v.id }, data: { priceOverride: po, isActive: active } });
        changed++;
      }
    }
    return { ok: true, message: changed ? `Обновлено: ${changed}` : "Без изменений" };
  },
  { action: "product.variants_save", entity: "Product" },
);

export const deleteVariant = adminAction(
  "products.edit",
  z.object({ variantId: z.string() }),
  async (i) => {
    const used = await prisma.orderItem.count({ where: { variantId: i.variantId } });
    if (used) {
      await prisma.productVariant.update({ where: { id: i.variantId }, data: { isActive: false } });
      return { ok: true, message: "Вариант есть в заказах — он скрыт, а не удалён" };
    }
    await prisma.productVariant.delete({ where: { id: i.variantId } });
    return { ok: true, message: "Вариант удалён" };
  },
  { action: "product.variant_delete", entity: "ProductVariant" },
);

export const saveRecommendations = adminAction(
  "products.edit",
  z.object({ id: z.string(), recommended: zf.ids() }),
  async (i) => {
    const ids = i.recommended.filter((x) => x !== i.id).slice(0, 12);
    await prisma.$transaction([
      prisma.productRecommendation.deleteMany({ where: { productId: i.id } }),
      prisma.productRecommendation.createMany({ data: ids.map((r, n) => ({ productId: i.id, recommendedId: r, sortOrder: n })) }),
    ]);
  },
  { action: "product.recommendations", entity: "Product" },
);

/** Products that were ever ordered are archived instead of deleted, to keep order history intact. */
export const deleteProduct = adminAction(
  "products.edit",
  z.object({ id: z.string() }),
  async (i) => {
    const ordered = await prisma.orderItem.count({ where: { productId: i.id } });
    if (ordered) {
      await prisma.product.update({ where: { id: i.id }, data: { status: "ARCHIVED" } });
      return { ok: true, message: "Товар есть в заказах — перемещён в архив", redirect: "/admin/products" };
    }
    const { deleteImage } = await import("@/server/media/service");
    const imgs = await prisma.productImage.findMany({ where: { productId: i.id } });
    for (const img of imgs) await deleteImage(img.id);
    await prisma.product.delete({ where: { id: i.id } });
    return { ok: true, message: "Товар удалён", redirect: "/admin/products" };
  },
  { action: "product.delete", entity: "Product" },
);

/** Excel / CSV import: validates the whole file first, then writes in one transaction. */
export async function importProducts(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  try {
    const staff = await requireStaff("products.edit");
    const file = fd.get("file");
    if (!(file instanceof File) || !file.size) return { ok: false, error: "Выберите файл .xlsx или .csv" };
    if (file.size > 1.8 * 1024 * 1024) return { ok: false, error: "Файл больше 1.8 МБ — разделите его на части" };
    const buf = Buffer.from(await file.arrayBuffer());
    const isXlsx = buf.subarray(0, 2).toString("latin1") === "PK";
    const rows = isXlsx ? await parseXlsx(buf) : parseCsv(buf.toString("utf8"));
    const r = await importRows(rows, staff.id, true);
    await audit({ staffId: staff.id, action: "product.import", entity: "Product", data: { file: file.name, ...r, restocked: r.restocked.length }, ip: await clientIp() });
    if (r.errors.length) return { ok: false, error: `Ничего не импортировано. Ошибки:\n${r.errors.slice(0, 15).join("\n")}${r.errors.length > 15 ? `\n…и ещё ${r.errors.length - 15}` : ""}` };
    for (const id of r.restocked) await notifyBackInStock(id);
    revalidatePath("/admin/products");
    return { ok: true, message: `Создано товаров: ${r.productsCreated}, обновлено: ${r.productsUpdated}, новых вариантов: ${r.variantsCreated}, изменений остатков: ${r.stockChanged}` };
  } catch (e) {
    return toResult(e);
  }
}
