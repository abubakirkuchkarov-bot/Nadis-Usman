import { prisma, type Tx } from "./db";

export type ResolvedShipping = {
  countryCode: string;
  regionName: string;
  price: number;
  freeFrom: number | null;
  etaMinDays: number;
  etaMaxDays: number;
  requiresPostalCode: boolean;
};

/** Returns null when the store does not deliver to this country/region. */
export async function resolveShipping(countryCode: string, region: string, db: Tx | typeof prisma = prisma): Promise<ResolvedShipping | null> {
  const country = await db.shippingCountry.findUnique({ where: { code: countryCode }, include: { regions: true } });
  if (!country || !country.isActive) return null;
  const activeRegions = country.regions.filter((r) => r.isActive);
  let match = null as (typeof country.regions)[number] | null;
  if (country.regions.length) {
    const needle = region.trim().toLowerCase();
    match = activeRegions.find((r) => [r.id, r.nameRu, r.nameUz, r.nameEn].some((n) => n.toLowerCase() === needle)) ?? null;
    if (!match) return null; // country is split into regions and this one is not served
  }
  return {
    countryCode: country.code,
    regionName: match ? match.nameRu : region.trim(),
    price: match?.price ?? country.price,
    freeFrom: match?.freeFrom ?? country.freeFrom ?? null,
    etaMinDays: match?.etaMinDays ?? country.etaMinDays,
    etaMaxDays: match?.etaMaxDays ?? country.etaMaxDays,
    requiresPostalCode: country.requiresPostalCode,
  };
}

export async function activeShippingCountries() {
  return prisma.shippingCountry.findMany({
    where: { isActive: true },
    orderBy: [{ sortOrder: "asc" }, { nameEn: "asc" }],
    include: { regions: { where: { isActive: true }, orderBy: [{ sortOrder: "asc" }, { nameRu: "asc" }] } },
  });
}
