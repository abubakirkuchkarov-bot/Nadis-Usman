import { prisma } from "@/server/db";
import { primaryImageUrl } from "@/server/media/urls";
import { siteUrl } from "@/lib/seo";
import { isLocale, tr, type Locale } from "@/lib/i18n/config";

export const revalidate = 3600;

const cell = (v: string | number) => {
  const s = String(v).replace(/\s+/g, " ").trim();
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const abs = (u: string, base: string) => (u.startsWith("http") ? u : `${base}${u}`);

/**
 * Meta (Facebook/Instagram) catalog feed, one row per in-stock-aware variant,
 * grouped by item_group_id = product SKU. Only ACTIVE products with a ready photo.
 */
export async function GET(req: Request) {
  const l = new URL(req.url).searchParams.get("locale") ?? "ru";
  const locale: Locale = isLocale(l) ? l : "ru";
  const base = siteUrl();
  const products = await prisma.product.findMany({
    where: { status: "ACTIVE", images: { some: { status: "READY" } } },
    include: {
      category: true,
      images: { where: { status: "READY" }, orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }] },
      variants: { where: { isActive: true }, include: { color: true, size: true } },
    },
  });
  const head = ["id", "item_group_id", "title", "description", "availability", "condition", "price", "sale_price", "link", "image_link", "additional_image_link", "brand", "color", "size", "gender", "age_group", "product_type", "inventory"];
  const rows: string[] = [head.join(",")];
  for (const p of products) {
    for (const v of p.variants) {
      const imgs = p.images.filter((i) => !i.colorId || i.colorId === v.colorId);
      const main = imgs[0] ?? p.images[0];
      const price = v.priceOverride ?? p.price;
      const regular = p.compareAtPrice && p.compareAtPrice > price ? p.compareAtPrice : price;
      rows.push([
        v.sku, p.sku, tr(p, "name", locale), tr(p, "description", locale) || tr(p, "name", locale),
        v.stock > 0 ? "in stock" : "out of stock", "new",
        `${regular} UZS`, regular > price ? `${price} UZS` : "",
        `${base}/${locale}/p/${p.slug}?color=${v.color.code}&size=${v.size.code}`,
        abs(primaryImageUrl(main, 1080) ?? "", base),
        imgs.slice(1, 6).map((i) => abs(primaryImageUrl(i, 1080) ?? "", base)).join(","),
        "NADISOSMAN", tr(v.color, "name", locale), v.size.code, "female", "adult", tr(p.category, "name", locale), v.stock,
      ].map(cell).join(","));
    }
  }
  return new Response(rows.join("\n"), { headers: { "content-type": "text/csv; charset=utf-8", "cache-control": "public, max-age=0, s-maxage=3600" } });
}
