import { after } from "next/server";
import { z } from "zod";
import { route, parseJson } from "@/server/api";
import { requireStaff } from "@/server/auth/staff";
import { Errors } from "@/server/errors";
import { ImageError } from "@/server/media/process";
import { maxUploadBytes } from "@/server/media/service";
import { deleteInboxItems, listInbox, loadCatalog, processInboxPreview, storeInboxOriginal, suggestPlacements } from "@/server/photo-studio";
import { audit } from "@/server/audit";

export const maxDuration = 60;

/** Inbox photos, suggestions for them and the product list for manual placement. */
export const GET = route(async () => {
  await requireStaff("products.edit");
  const [items, suggestions, catalog] = await Promise.all([listInbox(), suggestPlacements(), loadCatalog()]);
  return { items, suggestions, products: catalog.products };
});

/** Direct multipart upload into the inbox (local storage / small files). One file per request. */
export const POST = route(async (req) => {
  const staff = await requireStaff("products.edit");
  const len = Number(req.headers.get("content-length") || 0);
  if (len > (await maxUploadBytes()) + 64 * 1024) throw new ImageError("FILE_TOO_LARGE");
  const fd = await req.formData();
  const file = fd.get("file");
  if (!(file instanceof File)) throw Errors.invalid("NO_FILE");
  const buffer = Buffer.from(await file.arrayBuffer());
  const item = await storeInboxOriginal({ buffer, originalName: file.name, staffId: staff.id });
  await audit({ staffId: staff.id, action: "photo.upload", entity: "PhotoInboxItem", entityId: item.id, data: { name: file.name, size: buffer.length } });
  after(() => processInboxPreview(item.id, buffer));
  return { id: item.id };
});

/** Removes photos from the inbox (original and preview are deleted). */
export const DELETE = route(async (req) => {
  const staff = await requireStaff("products.edit");
  const { ids } = await parseJson(req, z.object({ ids: z.array(z.string().max(40)).min(1).max(500) }));
  const removed = await deleteInboxItems(ids);
  await audit({ staffId: staff.id, action: "photo.delete", entity: "PhotoInboxItem", data: { count: removed } });
  return { removed };
});
