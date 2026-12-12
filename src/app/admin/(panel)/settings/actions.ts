"use server";

import { tk } from "@/lib/admin-i18n";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { adminAction, zf } from "@/server/admin-action";
import { setSetting } from "@/server/settings";
import { AppError } from "@/server/errors";
import { parseHours, parsePoint, type StoreLocation } from "@/lib/store-location";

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

const day = zf.str(20);

/** Shop address for the "Find us" block. An empty Russian address hides the block. */
export const saveLocation = adminAction(
  "settings.edit",
  z.object({
    addressRu: zf.str(200), addressUz: zf.str(200), addressEn: zf.str(200),
    landmarkRu: zf.str(200), landmarkUz: zf.str(200), landmarkEn: zf.str(200),
    point: zf.str(2000),
    day0: day, day1: day, day2: day, day3: day, day4: day, day5: day, day6: day,
  }),
  async ({ point, day0, day1, day2, day3, day4, day5, day6, ...text }) => {
    const p = point ? parsePoint(point) : null;
    if (point && !p) throw new AppError(tk("Точка на карте: вставьте координаты вида 41.311, 69.279 или полную ссылку (короткие ссылки не подходят)"), 422);
    const hours = [day0, day1, day2, day3, day4, day5, day6].map(parseHours);
    if (hours.includes(null)) throw new AppError(tk("Часы работы: пишите в виде 10:00–22:00, выходной — пустое поле"), 422);
    const location: StoreLocation = { ...text, lat: p?.lat ?? null, lon: p?.lon ?? null, hours: hours as string[] };
    await setSetting("store.location", JSON.stringify(location));
    revalidatePath("/", "layout");
  },
  { action: "settings.location", entity: "Setting" },
);
