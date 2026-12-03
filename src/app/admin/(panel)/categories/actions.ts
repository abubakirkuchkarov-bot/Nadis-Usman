"use server";

import { tk } from "@/lib/admin-i18n";
import { z } from "zod";
import { adminAction, zf } from "@/server/admin-action";
import { prisma } from "@/server/db";
import { slugify, normalizeSku } from "@/lib/sku";
import { AppError } from "@/server/errors";

const tri = (n: string, req = false) => ({ [`${n}Ru`]: req ? zf.req(300) : zf.str(2000), [`${n}Uz`]: zf.str(2000), [`${n}En`]: zf.str(2000) });

const catSchema = z.object({
  id: z.string().optional(),
  slug: zf.str(80),
  parentId: zf.str(40),
  sortOrder: zf.int(),
  isActive: zf.bool(),
  ...tri("name", true),
  ...tri("description"),
});

function catData(i: z.output<typeof catSchema>) {
  const s = i as unknown as Record<string, string>;
  // The prayer-wear category is "Намазники"; the word "Хиджабы" is not used in the store.
  if (/хиджаб|hijob|hijab/i.test([s.nameRu, s.nameUz, s.nameEn].join(" "))) throw new AppError(tk("Используйте название «Намазники» вместо «Хиджабы»"), 422);
  return {
    slug: slugify(i.slug || s.nameEn || s.nameRu),
    parentId: i.parentId || null,
    sortOrder: i.sortOrder,
    isActive: i.isActive,
    nameRu: s.nameRu, nameUz: s.nameUz, nameEn: s.nameEn,
    descriptionRu: s.descriptionRu, descriptionUz: s.descriptionUz, descriptionEn: s.descriptionEn,
  };
}

export const saveCategory = adminAction("categories.edit", catSchema, async (i) => {
  const data = catData(i);
  if (i.id && data.parentId === i.id) throw new AppError(tk("Категория не может быть родителем самой себя"), 422);
  if (i.id) await prisma.category.update({ where: { id: i.id }, data });
  else await prisma.category.create({ data });
  return { ok: true, message: i.id ? tk("Сохранено") : tk("Категория создана") };
}, { action: "category.save", entity: "Category" });

export const deleteCategory = adminAction("categories.edit", z.object({ id: z.string() }), async (i, _staff, t) => {
  const n = await prisma.product.count({ where: { categoryId: i.id } });
  if (n) throw new AppError(t("В категории {n} товаров — сначала перенесите их или скройте категорию", { n }), 409);
  await prisma.category.delete({ where: { id: i.id } });
  return { ok: true, message: tk("Удалено") };
}, { action: "category.delete", entity: "Category" });

export const saveColor = adminAction("categories.edit", z.object({
  id: z.string().optional(), code: zf.req(8).transform(normalizeSku).refine((s) => /^[A-Z0-9]{2,8}$/.test(s), tk("2–8 латинских букв/цифр")),
  nameRu: zf.req(60), nameUz: zf.str(60), nameEn: zf.str(60), hex: z.string().regex(/^#[0-9a-fA-F]{6}$/), sortOrder: zf.int(),
}), async (i) => {
  const { id, ...data } = i;
  if (id) {
    const before = await prisma.color.findUniqueOrThrow({ where: { id } });
    if (before.code !== data.code) {
      const used = await prisma.productVariant.count({ where: { colorId: id } });
      if (used) throw new AppError(tk("Код цвета используется в SKU вариантов — его нельзя изменить"), 409);
    }
    await prisma.color.update({ where: { id }, data });
  } else await prisma.color.create({ data });
}, { action: "color.save", entity: "Color" });

export const saveSize = adminAction("categories.edit", z.object({
  id: z.string().optional(), code: zf.req(8).transform(normalizeSku).refine((s) => /^[A-Z0-9]{1,8}$/.test(s), tk("1–8 латинских букв/цифр")),
  labelRu: zf.req(40), labelUz: zf.str(40), labelEn: zf.str(40), sortOrder: zf.int(),
}), async (i) => {
  const { id, ...data } = i;
  if (id) {
    const before = await prisma.size.findUniqueOrThrow({ where: { id } });
    if (before.code !== data.code && (await prisma.productVariant.count({ where: { sizeId: id } }))) throw new AppError(tk("Код размера используется в SKU вариантов — его нельзя изменить"), 409);
    await prisma.size.update({ where: { id }, data });
  } else await prisma.size.create({ data });
}, { action: "size.save", entity: "Size" });

export const deleteColor = adminAction("categories.edit", z.object({ id: z.string() }), async (i) => {
  await prisma.color.delete({ where: { id: i.id } });
  return { ok: true, message: tk("Удалено") };
}, { action: "color.delete", entity: "Color" });

export const deleteSize = adminAction("categories.edit", z.object({ id: z.string() }), async (i) => {
  await prisma.size.delete({ where: { id: i.id } });
  return { ok: true, message: tk("Удалено") };
}, { action: "size.delete", entity: "Size" });
