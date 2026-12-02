import { after } from "next/server";
import { route, parseJson } from "@/server/api";
import { requireStaff } from "@/server/auth/staff";
import { applyPlacementPlan, placementPlanSchema } from "@/server/photo-studio";
import { processStoredImage } from "@/server/media/service";
import { audit } from "@/server/audit";

export const maxDuration = 120;

/** Applies a reviewed placement plan (manual selection today; any future suggester produces the same shape). */
export const POST = route(async (req) => {
  const staff = await requireStaff("products.edit");
  const plan = await parseJson(req, placementPlanSchema);
  const placed = await applyPlacementPlan(plan);
  await audit({ staffId: staff.id, action: "photo.place", entity: "ProductImage", data: { source: "manual", placed: placed.map((p) => ({ image: p.imageId, product: p.productId })) } });
  after(async () => {
    for (const p of placed) await processStoredImage(p.imageId);
  });
  return { placed: placed.length };
});
