import { prisma } from "@/server/db";
import { assertSafeTestDatabase } from "./test-db-guard";

/** Empties every table in the test database (never runs against DATABASE_URL from .env). */
export async function resetDb() {
  assertSafeTestDatabase(process.env.TEST_DATABASE_URL, undefined);
  if (process.env.DATABASE_URL !== process.env.TEST_DATABASE_URL) {
    throw new Error("resetDb refused: not pointed at TEST_DATABASE_URL");
  }
  const tables = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  await prisma.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(", ")} RESTART IDENTITY CASCADE`);
}

export async function seedCatalog() {
  const cat = await prisma.category.create({ data: { slug: "dresses", nameRu: "Платья", nameUz: "Ko‘ylaklar", nameEn: "Dresses" } });
  const cat2 = await prisma.category.create({ data: { slug: "namazniki", nameRu: "Намазники", nameUz: "Namozliklar", nameEn: "Prayer wear" } });
  const black = await prisma.color.create({ data: { code: "BLK", nameRu: "Чёрный", nameUz: "Qora", nameEn: "Black", hex: "#111111" } });
  const beige = await prisma.color.create({ data: { code: "BEI", nameRu: "Бежевый", nameUz: "Bej", nameEn: "Beige", hex: "#d9c4a5" } });
  const sizes = await Promise.all(
    ["S", "M", "L"].map((code, i) => prisma.size.create({ data: { code, labelRu: code, labelUz: code, labelEn: code, sortOrder: i } })),
  );
  const product = await prisma.product.create({
    data: {
      sku: "NDS-DR-001",
      slug: "elegant-dress",
      nameRu: "Элегантное платье",
      nameUz: "Nafis ko‘ylak",
      nameEn: "Elegant Dress",
      categoryId: cat.id,
      price: 450000,
      status: "ACTIVE",
      variants: {
        create: [black, beige].flatMap((c) =>
          sizes.map((s) => ({ sku: `NDS-DR-001-${c.code}-${s.code}`, colorId: c.id, sizeId: s.id, stock: 3 })),
        ),
      },
    },
    include: { variants: { include: { color: true, size: true } } },
  });
  const prayer = await prisma.product.create({
    data: {
      sku: "NDS-NM-001",
      slug: "prayer-set",
      nameRu: "Намазник",
      nameUz: "Namozlik",
      nameEn: "Prayer set",
      categoryId: cat2.id,
      price: 200000,
      status: "ACTIVE",
      variants: { create: [{ sku: "NDS-NM-001-BLK-M", colorId: black.id, sizeId: sizes[1].id, stock: 10 }] },
    },
    include: { variants: true },
  });
  await prisma.shippingCountry.create({
    data: {
      code: "UZ", nameRu: "Узбекистан", nameUz: "O‘zbekiston", nameEn: "Uzbekistan", isActive: true, price: 30000, freeFrom: 1000000,
      regions: { create: [{ nameRu: "Ташкент", nameUz: "Toshkent", nameEn: "Tashkent", price: 20000 }, { nameRu: "Самарканд", nameUz: "Samarqand", nameEn: "Samarkand" }] },
    },
  });
  await prisma.shippingCountry.create({ data: { code: "KZ", nameRu: "Казахстан", nameUz: "Qozog‘iston", nameEn: "Kazakhstan", isActive: false } });
  const v = (color: string, size: string) => product.variants.find((x) => x.color.code === color && x.size.code === size)!;
  return { cat, cat2, product, prayer, v };
}

export const checkoutInput = (over: Record<string, unknown> = {}) => ({
  firstName: "Malika",
  lastName: "Karimova",
  phone: "+998 90 123 45 67",
  country: "UZ",
  region: "Ташкент",
  city: "Ташкент",
  street: "Amir Temur",
  house: "1",
  locale: "ru" as const,
  ...over,
});
