"use server";

import { tk } from "@/lib/admin-i18n";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { adminAction, zf } from "@/server/admin-action";
import { prisma } from "@/server/db";
import { AppError } from "@/server/errors";

const tri = (n: string) => ({ [`${n}Ru`]: zf.str(300), [`${n}Uz`]: zf.str(300), [`${n}En`]: zf.str(300) });
const schema = z.object({
  id: z.string().optional(),
  placement: z.enum(["HERO", "PROMO_STRIP"]),
  ...tri("title"), ...tri("subtitle"), ...tri("cta"),
  href: zf.str(300), imageUrl: zf.str(500), mobileImageUrl: zf.str(500),
  sortOrder: zf.int(), isActive: zf.bool(), startsAt: zf.date(), endsAt: zf.date(),
});
const safeUrl = (u: string) => !u || u.startsWith("/") || /^https:\/\//.test(u);

export const saveBanner = adminAction("banners.edit", schema, async (i) => {
  const { id, ...data } = i as z.output<typeof schema> & Record<string, string>;
  for (const k of ["href", "imageUrl", "mobileImageUrl"] as const) if (!safeUrl(data[k])) throw new AppError(tk("Ссылки: относительные (/ru/sale) или https://"), 422);
  if (data.placement === "HERO" && !data.imageUrl && !data.mobileImageUrl) throw new AppError(tk("Для главного баннера нужно изображение"), 422);
  if (id) await prisma.banner.update({ where: { id }, data });
  else await prisma.banner.create({ data });
  revalidatePath("/", "layout");
  return { ok: true, message: id ? tk("Сохранено") : tk("Баннер создан") };
}, { action: "banner.save", entity: "Banner" });

export const deleteBanner = adminAction("banners.edit", z.object({ id: z.string() }), async (i) => {
  await prisma.banner.delete({ where: { id: i.id } });
  revalidatePath("/", "layout");
  return { ok: true, message: tk("Удалено") };
}, { action: "banner.delete", entity: "Banner" });
