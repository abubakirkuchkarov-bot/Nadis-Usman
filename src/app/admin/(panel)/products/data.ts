import "server-only";
import { prisma } from "@/server/db";
import type { AdminLang } from "@/lib/admin-i18n";
import { nextProductSku } from "@/lib/sku";

/** For the "New product" form: the SKU suggested for each category. */
export async function nextSkuByCategory(): Promise<Record<string, string>> {
  const [categories, products] = await Promise.all([
    prisma.category.findMany({ select: { id: true, slug: true } }),
    prisma.product.findMany({ select: { sku: true, categoryId: true } }),
  ]);
  const all = products.map((p) => p.sku);
  return Object.fromEntries(categories.map((c) => [c.id, nextProductSku(c.slug, products.filter((p) => p.categoryId === c.id).map((p) => p.sku), all)]));
}

export async function productFormOptions(lang: AdminLang = "ru") {
  const [categories, colors, sizes] = await Promise.all([
    prisma.category.findMany({ orderBy: [{ parentId: "asc" }, { sortOrder: "asc" }], include: { parent: { select: { nameRu: true, nameUz: true } } } }),
    prisma.color.findMany({ orderBy: { sortOrder: "asc" } }),
    prisma.size.findMany({ orderBy: { sortOrder: "asc" } }),
  ]);
  const n = (x: { nameRu: string; nameUz: string }) => (lang === "uz" && x.nameUz) || x.nameRu;
  return {
    categories: categories.map((c) => ({ id: c.id, label: c.parent ? `${n(c.parent)} → ${n(c)}` : n(c) })),
    colors: colors.map((c) => ({ id: c.id, label: `${n(c)} (${c.code})`, hint: c.hex })),
    sizes: sizes.map((s) => ({ id: s.id, label: s.code === "ONE" ? ((lang === "uz" && s.labelUz) || s.labelRu) : s.code })),
  };
}
