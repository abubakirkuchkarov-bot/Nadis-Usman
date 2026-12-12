import { prisma, type Tx } from "./db";

/** Store settings with safe defaults. Stored in the Setting table, editable in admin. */
export const DEFAULT_SETTINGS = {
  "store.name": "NADISOSMAN",
  "store.telegramUsername": "nadisosman",
  "store.phone": "",
  "store.email": "",
  "store.instagram": "https://instagram.com/nadisosman_uzb",
  /** JSON, see src/lib/store-location.ts */
  "store.location": "",
  "orders.reservationHours": 48,
  "orders.maxQuantityPerItem": 10,
  "loyalty.enabled": true,
  "loyalty.earnPercent": 3,
  "loyalty.maxRedeemPercent": 30,
  "uploads.maxFileMb": 30,
  "marketing.abandonedCartHours": 3,
} as const;

export type SettingKey = keyof typeof DEFAULT_SETTINGS;
type SettingValue<K extends SettingKey> = (typeof DEFAULT_SETTINGS)[K] extends number
  ? number
  : (typeof DEFAULT_SETTINGS)[K] extends boolean
    ? boolean
    : string;

export async function getSetting<K extends SettingKey>(key: K, db: Tx | typeof prisma = prisma): Promise<SettingValue<K>> {
  const row = await db.setting.findUnique({ where: { key } });
  const def = DEFAULT_SETTINGS[key];
  if (!row) return def as SettingValue<K>;
  const v = row.value as unknown;
  if (typeof def === "number") return (typeof v === "number" ? v : Number(v) || def) as SettingValue<K>;
  if (typeof def === "boolean") return (typeof v === "boolean" ? v : def) as SettingValue<K>;
  return (typeof v === "string" ? v : def) as SettingValue<K>;
}

export async function getAllSettings(): Promise<Record<SettingKey, string | number | boolean>> {
  const rows = await prisma.setting.findMany();
  const out = { ...DEFAULT_SETTINGS } as Record<SettingKey, string | number | boolean>;
  for (const r of rows) if (r.key in out) out[r.key as SettingKey] = r.value as string | number | boolean;
  return out;
}

export async function setSetting(key: SettingKey, value: string | number | boolean) {
  await prisma.setting.upsert({ where: { key }, create: { key, value }, update: { value } });
}
