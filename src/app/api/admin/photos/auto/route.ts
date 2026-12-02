import { after } from "next/server";
import { z } from "zod";
import { route, parseJson } from "@/server/api";
import { requireStaff } from "@/server/auth/staff";
import { autoPlaceByFilename } from "@/server/photo-studio";
import { processStoredImage } from "@/server/media/service";
import { audit } from "@/server/audit";

export const maxDuration = 120;

/** Places inbox photos whose file names contain an existing product SKU. Optional `ids` limits it to a batch. */
export const POST = route(async (req) => {
  const staff = await requireStaff("products.edit");
  const { ids } = await parseJson(req, z.object({ ids: z.array(z.string().max(40)).max(500).optional() }));
  const placed = await autoPlaceByFilename(ids);
  if (placed.length) {
    await audit({ staffId: staff.id, action: "photo.place", entity: "ProductImage", data: { source: "filename", placed: placed.map((p) => ({ image: p.imageId, product: p.productId })) } });
    after(async () => {
      for (const p of placed) await processStoredImage(p.imageId);
    });
  }
  return { placed: placed.length, products: new Set(placed.map((p) => p.productId)).size };
});
