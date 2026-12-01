import "server-only";
import { prisma } from "./db";
import { tr, type Locale } from "@/lib/i18n/config";
import { primaryImageUrl, srcSet } from "./media/urls";
import type { Prisma } from "@/generated/prisma/client";

export type CardImage = { src: string; srcSet: string; blur: string | null; width: number | null; height: number | null; alt: string };
export type ProductCardData = {
  id: string;
  slug: string;
  sku: string;
  name: string;
  price: number;
  compareAtPrice: number | null;
  image: CardImage | null;
  hoverImage: CardImage | null;
  isNew: boolean;
  isBestseller: boolean;
  colors: { code: string; hex: string; name: string }[];
  inStock: boolean;
  categoryName: string;
};

const cardInclude = {
  category: true,
  images: { where: { status: "READY" }, orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }], take: 2 },
  variants: { where: { isActive: true }, include: { color: true } },
} satisfies Prisma.ProductInclude;

type CardRow = Prisma.ProductGetPayload<{ include: typeof cardInclude }>;

function toImage(img: CardRow["images"][number] | undefined, alt: string, locale: Locale): CardImage | null {
  if (!img) return null;
  const src = primaryImageUrl(img, 640);
  if (!src) return null;
  return { src, srcSet: srcSet(img), blur: img.blurDataUrl, width: img.width, height: img.height, alt: tr(img, "alt", locale) || alt };
}

export function toCard(p: CardRow, locale: Locale): ProductCardData {
  const name = tr(p, "name", locale);
  const colors = new Map<string, { code: string; hex: string; name: string }>();
  for (const v of p.variants) colors.set(v.color.code, { code: v.color.code, hex: v.color.hex, name: tr(v.color, "name", locale) });
  return {
    id: p.id,
    slug: p.slug,
    sku: p.sku,
    name,
    price: p.price,
    compareAtPrice: p.compareAtPrice && p.compareAtPrice > p.price ? p.compareAtPrice : null,
    image: toImage(p.images[0], name, locale),
    hoverImage: toImage(p.images[1], name, locale),
    isNew: p.isNew,
    isBestseller: p.isBestseller,
    colors: [...colors.values()],
    inStock: p.variants.some((v) => v.stock > 0),
    categoryName: tr(p.category, "name", locale),
  };
}

export type ListingFilter = {
  categorySlugs?: string[];
  collectionSlug?: string;
  isNew?: boolean;
  onSale?: boolean;
  bestsellers?: boolean;
  q?: string;
  size?: string;
  color?: string;
  sort?: "new" | "price_asc" | "price_desc" | "popular";
  page?: number;
  perPage?: number;
  excludeIds?: string[];
};

export async function listProducts(f: ListingFilter, locale: Locale) {
  const perPage = Math.min(f.perPage ?? 24, 60);
  const page = Math.max(1, f.page ?? 1);
  const where: Prisma.ProductWhereInput = { status: "ACTIVE" };
  const and: Prisma.ProductWhereInput[] = [];
  if (f.categorySlugs?.length) and.push({ OR: [{ category: { slug: { in: f.categorySlugs } } }, { category: { parent: { slug: { in: f.categorySlugs } } } }] });
  if (f.collectionSlug) and.push({ collections: { some: { collection: { slug: f.collectionSlug, isActive: true } } } });
  if (f.isNew) and.push({ OR: [{ isNew: true }, { publishedAt: { gte: new Date(Date.now() - 30 * 86400_000) } }] });
  if (f.onSale) and.push({ compareAtPrice: { not: null } });
  if (f.bestsellers) and.push({ OR: [{ isBestseller: true }, { salesCount: { gt: 0 } }] });
  if (f.size) and.push({ variants: { some: { isActive: true, stock: { gt: 0 }, size: { code: f.size } } } });
  if (f.color) and.push({ variants: { some: { isActive: true, color: { code: f.color } } } });
  if (f.excludeIds?.length) and.push({ id: { notIn: f.excludeIds } });
  if (f.q) {
    const q = f.q.trim().slice(0, 80);
    and.push({
      OR: [
        { nameRu: { contains: q, mode: "insensitive" } },
        { nameUz: { contains: q, mode: "insensitive" } },
        { nameEn: { contains: q, mode: "insensitive" } },
        { sku: { contains: q, mode: "insensitive" } },
        { variants: { some: { sku: { contains: q, mode: "insensitive" } } } },
      ],
    });
  }
  if (and.length) where.AND = and;
  const orderBy: Prisma.ProductOrderByWithRelationInput[] =
    f.sort === "price_asc"
      ? [{ price: "asc" }]
      : f.sort === "price_desc"
        ? [{ price: "desc" }]
        : f.sort === "popular" || f.bestsellers
          ? [{ isBestseller: "desc" }, { salesCount: "desc" }, { createdAt: "desc" }]
          : [{ publishedAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }];
  const [rows, total] = await Promise.all([
    prisma.product.findMany({ where, include: cardInclude, orderBy, skip: (page - 1) * perPage, take: perPage }),
    prisma.product.count({ where }),
  ]);
  // Sold-out items go last in listings so customers see what they can buy.
  const cards = rows.map((r) => toCard(r, locale));
  cards.sort((a, b) => Number(b.inStock) - Number(a.inStock));
  return { items: cards, total, page, pages: Math.max(1, Math.ceil(total / perPage)) };
}

export async function getProductBySlug(slug: string) {
  return prisma.product.findFirst({
    where: { slug, status: "ACTIVE" },
    include: {
      category: { include: { parent: true } },
      images: { where: { status: "READY" }, orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }] },
      variants: { where: { isActive: true }, include: { color: true, size: true }, orderBy: [{ color: { sortOrder: "asc" } }, { size: { sortOrder: "asc" } }] },
      recommendations: { orderBy: { sortOrder: "asc" }, include: { recommended: { include: cardInclude } } },
    },
  });
}

export async function relatedProducts(productId: string, categoryId: string, locale: Locale, take = 8) {
  const rows = await prisma.product.findMany({
    where: { status: "ACTIVE", categoryId, id: { not: productId } },
    include: cardInclude,
    orderBy: [{ salesCount: "desc" }, { createdAt: "desc" }],
    take,
  });
  return rows.map((r) => toCard(r, locale));
}

export async function productCardsByIds(ids: string[], locale: Locale) {
  if (!ids.length) return [];
  const rows = await prisma.product.findMany({ where: { id: { in: ids }, status: "ACTIVE" }, include: cardInclude });
  const map = new Map(rows.map((r) => [r.id, toCard(r, locale)]));
  return ids.map((id) => map.get(id)).filter(Boolean) as ProductCardData[];
}

export async function navCategories() {
  return prisma.category.findMany({
    where: { isActive: true },
    orderBy: [{ sortOrder: "asc" }, { nameRu: "asc" }],
    include: { parent: { select: { slug: true } } },
  });
}

export async function activeBanners(placement: "HERO" | "PROMO_STRIP" | "COLLECTION") {
  const now = new Date();
  return prisma.banner.findMany({
    where: {
      placement,
      isActive: true,
      AND: [{ OR: [{ startsAt: null }, { startsAt: { lte: now } }] }, { OR: [{ endsAt: null }, { endsAt: { gte: now } }] }],
    },
    orderBy: { sortOrder: "asc" },
  });
}

export async function contentBlocks(keys: string[]) {
  const rows = await prisma.contentBlock.findMany({ where: { key: { in: keys } } });
  return new Map(rows.map((r) => [r.key, r]));
}
