/** URL helpers usable in server components (no Node-only imports). */

export const RENDITION_WIDTHS = [320, 640, 1080, 1600] as const;

export function publicMediaUrl(key: string): string {
  const base = process.env.S3_PUBLIC_URL || process.env.NEXT_PUBLIC_MEDIA_BASE_URL;
  if (process.env.STORAGE_DRIVER === "s3" && base) return `${base.replace(/\/$/, "")}/${key}`;
  return `/media/${key}`;
}

type ImageLike = { renditions: unknown; status?: string };

export function renditionMap(img: ImageLike): Record<string, string> {
  if (!img.renditions || typeof img.renditions !== "object") return {};
  return img.renditions as Record<string, string>;
}

/** Best rendition URL at or above the requested width. */
export function primaryImageUrl(img: ImageLike, width = 640): string | null {
  const map = renditionMap(img);
  const widths = Object.keys(map).map(Number).sort((a, b) => a - b);
  if (!widths.length) return null;
  const w = widths.find((x) => x >= width) ?? widths[widths.length - 1];
  return publicMediaUrl(map[String(w)]);
}

export function srcSet(img: ImageLike): string {
  const map = renditionMap(img);
  return Object.keys(map)
    .map(Number)
    .sort((a, b) => a - b)
    .map((w) => `${publicMediaUrl(map[String(w)])} ${w}w`)
    .join(", ");
}
