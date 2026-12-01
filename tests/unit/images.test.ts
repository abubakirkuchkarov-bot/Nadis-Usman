import { describe, it, expect } from "vitest";
import sharp from "sharp";
import { detectImageType, processImage, ImageError } from "@/server/media/process";

async function photo(w: number, h: number, fmt: "jpeg" | "png" | "webp" = "jpeg") {
  return sharp({ create: { width: w, height: h, channels: 3, background: { r: 200, g: 180, b: 160 } } })[fmt]().toBuffer();
}

describe("image processing", () => {
  it("detects real type by content, not extension", async () => {
    expect((await detectImageType(await photo(300, 300, "png"))).mime).toBe("image/png");
    await expect(detectImageType(Buffer.from("<svg onload=alert(1)>"))).rejects.toBeInstanceOf(ImageError);
    await expect(detectImageType(Buffer.from("%PDF-1.4 fake"))).rejects.toBeInstanceOf(ImageError);
  });
  it("converts a large photo into WebP renditions without upscaling", async () => {
    const out = await processImage(await photo(4000, 5000), "image/jpeg");
    expect(out.width).toBe(4000);
    expect(out.renditions.map((r) => r.width)).toEqual([320, 640, 1080, 1600]);
    const meta = await sharp(out.renditions[3].buffer).metadata();
    expect(meta.format).toBe("webp");
    expect(meta.width).toBe(1600);
    expect(out.blurDataUrl.startsWith("data:image/webp;base64,")).toBe(true);
    const small = await processImage(await photo(500, 700, "webp"), "image/webp");
    expect(small.renditions.map((r) => r.width)).toEqual([320, 500]);
  });
  it("applies EXIF orientation", async () => {
    const rotated = await sharp(await photo(1200, 800)).withMetadata({ orientation: 6 }).jpeg().toBuffer();
    const out = await processImage(rotated, "image/jpeg");
    expect(out.width).toBe(800);
    expect(out.height).toBe(1200);
  });
  it("rejects tiny and corrupt images", async () => {
    await expect(processImage(await photo(100, 100), "image/jpeg")).rejects.toMatchObject({ code: "IMAGE_TOO_SMALL" });
    const broken = Buffer.concat([(await photo(800, 800)).subarray(0, 200)]);
    await expect(processImage(broken, "image/jpeg")).rejects.toBeInstanceOf(ImageError);
  });
});
