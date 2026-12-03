"use server";

import { tk } from "@/lib/admin-i18n";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { adminAction, zf } from "@/server/admin-action";
import { setSetting } from "@/server/settings";
import { AppError } from "@/server/errors";

export const saveSettings = adminAction(
  "settings.edit",
  z.object({
    phone: zf.str(30), email: zf.str(120), instagram: zf.str(200),
    reservationHours: z.coerce.number().int().min(1).max(336),
    maxQuantityPerItem: z.coerce.number().int().min(1).max(100),
    maxFileMb: z.coerce.number().int().min(1).max(100),
    abandonedCartHours: z.coerce.number().int().min(1).max(168),
  }),
  async (i) => {
    if (i.instagram && !/^https:\/\/(www\.)?instagram\.com\//.test(i.instagram)) throw new AppError(tk("Instagram: ссылка вида https://instagram.com/…"), 422);
    if (i.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(i.email)) throw new AppError(tk("Неверный email"), 422);
    await setSetting("store.phone", i.phone);
    await setSetting("store.email", i.email);
    await setSetting("store.instagram", i.instagram);
    await setSetting("orders.reservationHours", i.reservationHours);
    await setSetting("orders.maxQuantityPerItem", i.maxQuantityPerItem);
    await setSetting("uploads.maxFileMb", i.maxFileMb);
    await setSetting("marketing.abandonedCartHours", i.abandonedCartHours);
    revalidatePath("/", "layout");
  },
  { action: "settings.save", entity: "Setting" },
);
