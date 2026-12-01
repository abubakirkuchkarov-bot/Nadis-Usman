import { randomUUID } from "node:crypto";
import { route } from "@/server/api";
import { requireStaff } from "@/server/auth/staff";
import { hasPermission } from "@/server/permissions";
import { ForbiddenError } from "@/server/permissions";
import { storage } from "@/server/media/storage";
import { publicMediaUrl } from "@/server/media/urls";
import { detectImageType, ImageError, processImage } from "@/server/media/process";
import { maxUploadBytes } from "@/server/media/service";
import { audit } from "@/server/audit";

export const maxDuration = 60;

/**
 * Generic image upload for banners, collections and Instagram tiles. The original
 * is kept under originals/, the largest WebP rendition URL is returned.
 */
export const POST = route(async (req) => {
  const staff = await requireStaff();
  if (!["banners.edit", "content.edit", "categories.edit"].some((p) => hasPermission(staff.role, p as never))) throw new ForbiddenError("banners.edit");
  const fd = await req.formData();
  const file = fd.get("file");
  if (!(file instanceof File)) throw new ImageError("UNSUPPORTED_TYPE");
  if (file.size > (await maxUploadBytes())) throw new ImageError("FILE_TOO_LARGE");
  const buf = Buffer.from(await file.arrayBuffer());
  const type = await detectImageType(buf);
  const id = randomUUID();
  const folder = String(fd.get("folder") || "misc").replace(/[^a-z]/g, "").slice(0, 20) || "misc";
  await storage().put(`originals/${folder}/${id}.${type.ext}`, buf, type.mime);
  const out = await processImage(buf, type.mime);
  const urls: Record<string, string> = {};
  for (const r of out.renditions) {
    const key = `public/${folder}/${id}-${r.width}.webp`;
    await storage().put(key, r.buffer, "image/webp");
    urls[r.width] = publicMediaUrl(key);
  }
  const largest = out.renditions[out.renditions.length - 1];
  await audit({ staffId: staff.id, action: "media.upload", entity: "Media", entityId: id, data: { folder, name: file.name } });
  return { url: urls[largest.width], urls, width: out.width, height: out.height };
});
