import { randomUUID } from "node:crypto";
import { z } from "zod";
import { route, parseJson } from "@/server/api";
import { requireStaff } from "@/server/auth/staff";
import { storage, storageMode } from "@/server/media/storage";
import { maxUploadBytes } from "@/server/media/service";
import { ImageError } from "@/server/media/process";
import { Errors } from "@/server/errors";

const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/heic": "heic", "image/heif": "heif", "image/avif": "avif", "image/tiff": "tif", "image/gif": "gif" };

/** S3 mode: returns a short-lived presigned PUT URL so large photos bypass the serverless body limit. */
export const POST = route<RouteContext<"/api/admin/products/[id]/images/presign">>(async (req, ctx) => {
  await requireStaff("products.edit");
  const { id } = await ctx.params;
  if (storageMode() !== "s3") return { mode: "direct" };
  const b = await parseJson(req, z.object({ name: z.string().max(200), type: z.string().max(60), size: z.number().int().positive() }));
  if (b.size > (await maxUploadBytes())) throw new ImageError("FILE_TOO_LARGE");
  // Browsers often report HEIC as an empty type; the real type is checked by magic bytes on "complete".
  const ext = EXT[b.type] ?? (/\.(heic|heif)$/i.test(b.name) ? "heic" : null);
  if (!ext) throw new ImageError("UNSUPPORTED_TYPE");
  const key = `originals/products/${id}/${randomUUID()}.${ext}`;
  const s = storage();
  if (!s.presignPut) throw Errors.invalid("PRESIGN_UNAVAILABLE");
  const contentType = b.type || "application/octet-stream";
  return { mode: "s3", key, url: await s.presignPut(key, contentType, b.size), contentType };
});
