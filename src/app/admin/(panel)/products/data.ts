import "server-only";
import { prisma } from "@/server/db";
import type { AdminLang } from "@/lib/admin-i18n";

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
