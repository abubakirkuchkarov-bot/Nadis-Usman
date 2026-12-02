import sharp, { type Sharp, type Metadata } from "sharp";
import { fileTypeFromBuffer } from "file-type";
import { RENDITION_WIDTHS } from "./urls";

/** Formats accepted for upload. SVG is intentionally excluded (script injection risk). */
export const ALLOWED_MIME = new Set(["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif", "image/avif", "image/tiff", "image/gif"]);

export const ACCEPT_ATTR = ".jpg,.jpeg,.png,.webp,.heic,.heif,.avif,.tif,.tiff,.gif,image/*";

export class ImageError extends Error {
  constructor(public code: "UNSUPPORTED_TYPE" | "FILE_TOO_LARGE" | "CORRUPT_IMAGE" | "IMAGE_TOO_SMALL") {
    super(code);
  }
}

/** Detects the real type from magic bytes — the file extension is never trusted. */
export async function detectImageType(buf: Buffer): Promise<{ mime: string; ext: string }> {
  const t = await fileTypeFromBuffer(buf);
  if (!t || !ALLOWED_MIME.has(t.mime)) throw new ImageError("UNSUPPORTED_TYPE");
  return { mime: t.mime, ext: t.ext };
}

async function heicToJpeg(buf: Buffer): Promise<Buffer> {
  const mod = (await import("heic-convert")) as unknown as { default: (o: { buffer: Buffer; format: "JPEG"; quality: number }) => Promise<ArrayBuffer> };
  const out = await mod.default({ buffer: buf, format: "JPEG", quality: 0.95 });
  return Buffer.from(out);
}

export type ProcessedImage = {
  width: number;
  height: number;
  blurDataUrl: string;
  renditions: { width: number; buffer: Buffer }[];
};

/**
 * Turns any supported photo (any reasonable resolution) into web renditions:
 * auto-rotated by EXIF, colour-converted to sRGB, metadata stripped, WebP at
 * several widths (never upscaled) plus a tiny blurred placeholder.
 */
/**
 * Small WebP preview for the photo studio inbox. Applies the same checks as
 * processImage (decodable, not too small) so broken files are flagged before placement.
 */
export async function makePreview(input: Buffer, mime: string, previewWidth = 320): Promise<{ buffer: Buffer; width: number; height: number }> {
  let buf = input;
  if (mime === "image/heic" || mime === "image/heif") {
    try {
      buf = await heicToJpeg(input);
    } catch {
      throw new ImageError("CORRUPT_IMAGE");
    }
  }
  try {
    const meta = await sharp(buf).metadata();
    const rotated = (meta.orientation ?? 1) >= 5;
    const width = (rotated ? meta.height : meta.width) ?? 0;
    const height = (rotated ? meta.width : meta.height) ?? 0;
    if (width < 200 || height < 200) throw new ImageError("IMAGE_TOO_SMALL");
    const out = await sharp(buf, { failOn: "error", limitInputPixels: 300_000_000, animated: false })
      .rotate()
      .toColorspace("srgb")
      .resize({ width: previewWidth, withoutEnlargement: true })
      .webp({ quality: 70 })
      .toBuffer();
    return { buffer: out, width, height };
  } catch (e) {
    if (e instanceof ImageError) throw e;
    throw new ImageError("CORRUPT_IMAGE");
  }
}

export async function processImage(input: Buffer, mime: string): Promise<ProcessedImage> {
  let buf = input;
  if (mime === "image/heic" || mime === "image/heif") {
    try {
      buf = await heicToJpeg(input);
    } catch {
      throw new ImageError("CORRUPT_IMAGE");
    }
  }
  let base: Sharp;
  let meta: Metadata;
  try {
    base = sharp(buf, { failOn: "error", limitInputPixels: 300_000_000, animated: false }).rotate().toColorspace("srgb");
    meta = await sharp(buf).metadata();
  } catch {
    throw new ImageError("CORRUPT_IMAGE");
  }
  const rotated = (meta.orientation ?? 1) >= 5;
  const width = (rotated ? meta.height : meta.width) ?? 0;
  const height = (rotated ? meta.width : meta.height) ?? 0;
  if (width < 200 || height < 200) throw new ImageError("IMAGE_TOO_SMALL");

  const targets = RENDITION_WIDTHS.filter((w) => w <= width);
  if (!targets.length || targets[targets.length - 1] < Math.min(width, RENDITION_WIDTHS[RENDITION_WIDTHS.length - 1])) {
    targets.push(Math.min(width, RENDITION_WIDTHS[RENDITION_WIDTHS.length - 1]) as never);
  }
  const renditions: ProcessedImage["renditions"] = [];
  try {
    for (const w of [...new Set(targets)]) {
      const out = await base.clone().resize({ width: w, withoutEnlargement: true }).webp({ quality: 80, effort: 4 }).toBuffer();
      renditions.push({ width: w, buffer: out });
    }
    const blur = await base.clone().resize({ width: 16 }).blur().webp({ quality: 40 }).toBuffer();
    return { width, height, blurDataUrl: `data:image/webp;base64,${blur.toString("base64")}`, renditions };
  } catch {
    throw new ImageError("CORRUPT_IMAGE");
  }
}
