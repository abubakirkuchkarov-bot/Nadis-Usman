/**
 * OPTIONAL local test catalogue. Creates clearly marked demo products
 * (SKU prefix NDS-DEMO-) with generated placeholder photos that go through the
 * real upload pipeline (original stored → WebP renditions).
 *   npm run seed:demo            — create
 *   npm run seed:demo -- --remove — delete every NDS-DEMO-* product
 * Never run this against the production database.
 */
import "dotenv/config";
import sharp from "sharp";
import { prisma } from "../src/server/db";
import { storeOriginal, processStoredImage, deleteImage } from "../src/server/media/service";

const demo = [
  { sku: "NDS-DEMO-NK-001", cat: "nikah", ru: "Платье для никяха «Самарканд»", uz: "«Samarqand» nikoh ko‘ylagi", en: "Samarkand Nikah Dress", price: 1450000, old: null, colors: ["WHT", "MLK"], sizes: ["S", "M", "L"], isNew: true },
  { sku: "NDS-DEMO-BS-001", cat: "basic", ru: "Платье-рубашка лён", uz: "Zig‘ir ko‘ylak", en: "Linen Shirt Dress", price: 520000, old: 650000, colors: ["MLK", "OLV"], sizes: ["S", "M", "L", "XL"], isNew: false },
  { sku: "NDS-DEMO-AB-001", cat: "abayas", ru: "Абая с поясом", uz: "Kamarli abaya", en: "Belted Abaya", price: 690000, old: null, colors: ["BLK", "TAU"], sizes: ["M", "L", "XL"], isNew: true },
  { sku: "NDS-DEMO-AB-002", cat: "abayas", ru: "Абая кимоно", uz: "Kimono abaya", en: "Kimono Abaya", price: 740000, old: 820000, colors: ["NAV", "BRN"], sizes: ["ONE"], isNew: false },
  { sku: "NDS-DEMO-BS-002", cat: "basic", ru: "Туника оверсайз", uz: "Oversayz tunika", en: "Oversized Tunic", price: 320000, old: null, colors: ["WHT", "BEI", "GRY"], sizes: ["S", "M", "L"], isNew: true },
  { sku: "NDS-DEMO-BS-003", cat: "basic", ru: "Юбка плиссе", uz: "Plisse yubka", en: "Pleated Skirt", price: 280000, old: 340000, colors: ["BLK", "PNK"], sizes: ["S", "M", "L"], isNew: false },
  { sku: "NDS-DEMO-SP-001", cat: "sport", ru: "Спортивный костюм свободного кроя", uz: "Erkin bichimli sport kostyumi", en: "Relaxed Tracksuit", price: 590000, old: null, colors: ["GRY", "BLK"], sizes: ["S", "M", "L"], isNew: true },
  { sku: "NDS-DEMO-HW-001", cat: "headwear", ru: "Шёлковый платок", uz: "Ipak ro‘mol", en: "Silk Headscarf", price: 190000, old: null, colors: ["BEI", "PNK", "BLK"], sizes: ["ONE"], isNew: true },
  { sku: "NDS-DEMO-NP-001", cat: "namazniki-premium", ru: "Намазник премиум с юбкой", uz: "Yubkali premium namozlik", en: "Premium Prayer Set with Skirt", price: 480000, old: null, colors: ["WHT", "MLK", "PNK"], sizes: ["ONE"], isNew: true },
  { sku: "NDS-DEMO-NM-002", cat: "namazniki", ru: "Дорожный намазник", uz: "Safar namozligi", en: "Travel Prayer Set", price: 210000, old: 250000, colors: ["GRY", "NAV"], sizes: ["ONE"], isNew: false },
  { sku: "NDS-DEMO-NM-003", cat: "namazniki", ru: "Детский намазник", uz: "Bolalar namozligi", en: "Kids Prayer Set", price: 150000, old: null, colors: ["PNK", "WHT"], sizes: ["XS", "S"], isNew: true },
];

async function placeholder(hex: string, label: string) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1500" height="2000"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${hex}"/><stop offset="1" stop-color="#f6f1ea"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/><text x="50%" y="50%" text-anchor="middle" font-family="Georgia" font-size="64" letter-spacing="18" fill="#151413" opacity="0.55">NADISOSMAN</text><text x="50%" y="56%" text-anchor="middle" font-family="Georgia" font-size="34" fill="#151413" opacity="0.5">${label}</text><text x="50%" y="92%" text-anchor="middle" font-family="Arial" font-size="28" fill="#151413" opacity="0.4">DEMO</text></svg>`;
  return sharp(Buffer.from(svg)).jpeg({ quality: 88 }).toBuffer();
}

async function remove() {
  const products = await prisma.product.findMany({ where: { sku: { startsWith: "NDS-DEMO-" } }, include: { images: true } });
  for (const p of products) {
    for (const img of p.images) await deleteImage(img.id);
    await prisma.product.delete({ where: { id: p.id } });
  }
  await prisma.collection.deleteMany({ where: { slug: "demo-autumn" } });
  console.log(`Removed ${products.length} demo products.`);
}

async function main() {
  if (process.argv.includes("--remove")) return remove();
  if (process.env.NODE_ENV === "production" || process.env.VERCEL) throw new Error("Refusing to seed demo data in production");
  const colors = new Map((await prisma.color.findMany()).map((c) => [c.code, c]));
  const sizes = new Map((await prisma.size.findMany()).map((s) => [s.code, s]));
  for (const [i, d] of demo.entries()) {
    if (await prisma.product.findUnique({ where: { sku: d.sku } })) continue;
    const cat = await prisma.category.findUniqueOrThrow({ where: { slug: d.cat } });
    const p = await prisma.product.create({
      data: {
        sku: d.sku,
        slug: d.sku.toLowerCase(),
        nameRu: d.ru,
        nameUz: d.uz,
        nameEn: d.en,
        descriptionRu: "Демонстрационный товар для проверки магазина. Свободный силуэт, мягкая ткань, закрытый крой.",
        descriptionUz: "Do‘konni tekshirish uchun namunaviy mahsulot. Erkin siluet, yumshoq mato, yopiq bichim.",
        descriptionEn: "Demo product for testing the store. Relaxed silhouette, soft fabric, modest cut.",
        categoryId: cat.id,
        price: d.price,
        compareAtPrice: d.old,
        costPrice: Math.round(d.price * 0.45),
        status: "ACTIVE",
        isNew: d.isNew,
        isBestseller: i % 3 === 0,
        publishedAt: new Date(Date.now() - i * 86400_000),
        variants: {
          create: d.colors.flatMap((c, ci) =>
            d.sizes.map((s, si) => ({ sku: `${d.sku}-${c}-${s}`, colorId: colors.get(c)!.id, sizeId: sizes.get(s)!.id, stock: (ci + si + i) % 4 === 0 ? 0 : 2 + ((ci + si) % 5) })),
          ),
        },
      },
    });
    for (const c of d.colors) {
      const color = colors.get(c)!;
      const img = await storeOriginal({ productId: p.id, buffer: await placeholder(color.hex, d.en), originalName: `${d.sku}-${c}.jpg`, colorId: color.id });
      await processStoredImage(img.id);
    }
    console.log(`+ ${d.sku}`);
  }
  if (!(await prisma.collection.findUnique({ where: { slug: "demo-autumn" } }))) {
    const products = await prisma.product.findMany({ where: { sku: { startsWith: "NDS-DEMO-" } }, take: 6 });
    await prisma.collection.create({
      data: { slug: "demo-autumn", nameRu: "Осень (демо)", nameUz: "Kuz (demo)", nameEn: "Autumn (demo)", products: { create: products.map((p, i) => ({ productId: p.id, sortOrder: i })) } },
    });
  }
  console.log("Demo catalogue ready.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
