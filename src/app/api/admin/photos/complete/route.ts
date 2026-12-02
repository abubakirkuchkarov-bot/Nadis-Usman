import { after } from "next/server";
import { z } from "zod";
import { route, parseJson } from "@/server/api";
import { requireStaff } from "@/server/auth/staff";
import { processInboxPreview, registerInboxDirectUpload } from "@/server/photo-studio";
import { audit } from "@/server/audit";

export const maxDuration = 60;

export const POST = route(async (req) => {
  const staff = await requireStaff("products.edit");
  const b = await parseJson(req, z.object({ key: z.string().max(300), name: z.string().max(200) }));
  const { item, buffer } = await registerInboxDirectUpload({ key: b.key, originalName: b.name, staffId: staff.id });
  await audit({ staffId: staff.id, action: "photo.upload", entity: "PhotoInboxItem", entityId: item.id, data: { name: b.name, size: item.sizeBytes } });
  after(() => processInboxPreview(item.id, buffer));
  return { id: item.id };
});
