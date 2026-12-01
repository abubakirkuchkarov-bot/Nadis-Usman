import "server-only";
import { prisma } from "@/server/db";

export async function productFormOptions() {
  const [categories, colors, sizes] = await Promise.all([
    prisma.category.findMany({ orderBy: [{ parentId: "asc" }, { sortOrder: "asc" }], include: { parent: { select: { nameRu: true } } } }),
    prisma.color.findMany({ orderBy: { sortOrder: "asc" } }),
    prisma.size.findMany({ orderBy: { sortOrder: "asc" } }),
  ]);
  return {
    categories: categories.map((c) => ({ id: c.id, label: c.parent ? `${c.parent.nameRu} → ${c.nameRu}` : c.nameRu })),
    colors: colors.map((c) => ({ id: c.id, label: `${c.nameRu} (${c.code})`, hint: c.hex })),
    sizes: sizes.map((s) => ({ id: s.id, label: s.code === "ONE" ? s.labelRu : s.code })),
  };
}
