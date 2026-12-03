"use server";

import { tk } from "@/lib/admin-i18n";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { adminAction, zf } from "@/server/admin-action";
import { prisma } from "@/server/db";
import { slugify } from "@/lib/sku";
import { AppError } from "@/server/errors";

export const saveBlock = adminAction(
  "content.edit",
  z.object({ key: zf.req(80).refine((k) => /^[a-z0-9_.-]+$/.test(k), tk("Ключ: латиница, точки")), valueRu: zf.str(50000), valueUz: zf.str(50000), valueEn: zf.str(50000) }),
  async (i) => {
    await prisma.contentBlock.upsert({ where: { key: i.key }, create: i, update: { valueRu: i.valueRu, valueUz: i.valueUz, valueEn: i.valueEn } });
    revalidatePath("/", "layout");
  },
  { action: "content.save", entity: "ContentBlock" },
);

export const saveInstagram = adminAction(
  "content.edit",
  z.object({ id: z.string().optional(), imageUrl: zf.req(500), href: zf.req(300), sortOrder: zf.int(), isActive: zf.bool() }),
  async (i) => {
    if (!/^https:\/\/(www\.)?instagram\.com\//.test(i.href)) throw new AppError(tk("Ссылка должна вести на instagram.com"), 422);
    const { id, ...data } = i;
    if (id) await prisma.instagramPost.update({ where: { id }, data });
    else await prisma.instagramPost.create({ data });
  },
  { action: "instagram.save", entity: "InstagramPost" },
);

export const deleteInstagram = adminAction("content.edit", z.object({ id: z.string() }), async (i) => {
  await prisma.instagramPost.delete({ where: { id: i.id } });
  return { ok: true, message: tk("Удалено") };
}, { action: "instagram.delete", entity: "InstagramPost" });

const tri = (n: string, req = false) => ({ [`${n}Ru`]: req ? zf.req(200) : zf.str(2000), [`${n}Uz`]: zf.str(2000), [`${n}En`]: zf.str(2000) });
const colSchema = z.object({ id: z.string().optional(), slug: zf.str(80), imageUrl: zf.str(500), sortOrder: zf.int(), isActive: zf.bool(), productIds: zf.ids(), ...tri("name", true), ...tri("description") });

export const saveCollection = adminAction("content.edit", colSchema, async (i) => {
  const s = i as unknown as Record<string, string>;
  const data = {
    slug: slugify(i.slug || s.nameEn || s.nameRu), imageUrl: i.imageUrl || null, sortOrder: i.sortOrder, isActive: i.isActive,
    nameRu: s.nameRu, nameUz: s.nameUz, nameEn: s.nameEn, descriptionRu: s.descriptionRu, descriptionUz: s.descriptionUz, descriptionEn: s.descriptionEn,
  };
  await prisma.$transaction(async (tx) => {
    const c = i.id ? await tx.collection.update({ where: { id: i.id }, data }) : await tx.collection.create({ data });
    await tx.collectionProduct.deleteMany({ where: { collectionId: c.id } });
    await tx.collectionProduct.createMany({ data: i.productIds.map((p, n) => ({ collectionId: c.id, productId: p, sortOrder: n })) });
  });
  revalidatePath("/", "layout");
  return { ok: true, message: i.id ? tk("Сохранено") : tk("Коллекция создана") };
}, { action: "collection.save", entity: "Collection" });

export const deleteCollection = adminAction("content.edit", z.object({ id: z.string() }), async (i) => {
  await prisma.collection.delete({ where: { id: i.id } });
  return { ok: true, message: tk("Удалено") };
}, { action: "collection.delete", entity: "Collection" });
