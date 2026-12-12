import { storage } from "@/server/media/storage";

/**
 * Serves optimized renditions: from local storage in development, or from a private bucket
 * when S3_PUBLIC_URL is not set. Keys never change their content, so the CDN keeps a copy
 * and the bucket is read rarely. Originals are never served.
 */
export async function GET(_req: Request, ctx: RouteContext<"/media/[...key]">) {
  const { key } = await ctx.params;
  const path = key.join("/");
  if (!path.startsWith("public/") || path.includes("..") || !/\.(webp|avif|jpe?g|png)$/.test(path)) {
    return new Response("Not found", { status: 404 });
  }
  try {
    const buf = await storage().get(path);
    const type = path.endsWith(".webp") ? "image/webp" : path.endsWith(".avif") ? "image/avif" : path.endsWith(".png") ? "image/png" : "image/jpeg";
    return new Response(new Uint8Array(buf), { headers: { "content-type": type, "cache-control": "public, max-age=31536000, s-maxage=31536000, immutable", "x-content-type-options": "nosniff" } });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
