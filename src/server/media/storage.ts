import "server-only";
import { promises as fs } from "node:fs";
import path from "node:path";
import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

/**
 * Storage adapter. "local" keeps files in .local/storage (development only — the
 * Vercel filesystem is read-only). "s3" works with any S3-compatible service
 * (AWS S3, Cloudflare R2, Backblaze B2, MinIO…).
 * Keys: originals/…  (private originals, never served by /media)
 *       public/…     (optimized renditions served to the storefront)
 */
export interface Storage {
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  get(key: string): Promise<Buffer>;
  delete(key: string): Promise<void>;
  presignPut?(key: string, contentType: string, maxBytes: number): Promise<string>;
}

const LOCAL_ROOT = path.join(process.cwd(), ".local", "storage");

function safeLocalPath(key: string): string {
  const p = path.resolve(LOCAL_ROOT, key);
  if (!p.startsWith(path.resolve(LOCAL_ROOT) + path.sep)) throw new Error("Invalid storage key");
  return p;
}

const localStorage: Storage = {
  async put(key, body) {
    const p = safeLocalPath(key);
    await fs.mkdir(path.dirname(p), { recursive: true });
    await fs.writeFile(p, body);
  },
  async get(key) {
    return fs.readFile(safeLocalPath(key));
  },
  async delete(key) {
    await fs.rm(safeLocalPath(key), { force: true });
  },
};

/**
 * Connection settings: S3_* when set by hand, otherwise the AWS_* variables that the
 * Neon integration on Vercel provides (and rotates) itself. Neon supports path-style only.
 */
export function s3Config() {
  const own = Boolean(process.env.S3_ACCESS_KEY_ID);
  const env = process.env;
  return {
    region: (own ? env.S3_REGION : env.AWS_REGION) || "auto",
    endpoint: (own ? env.S3_ENDPOINT : env.AWS_ENDPOINT_URL_S3) || undefined,
    forcePathStyle: own ? env.S3_FORCE_PATH_STYLE === "true" : true,
    accessKeyId: own ? env.S3_ACCESS_KEY_ID : env.AWS_ACCESS_KEY_ID,
    secretAccessKey: own ? env.S3_SECRET_ACCESS_KEY : env.AWS_SECRET_ACCESS_KEY,
  };
}

let s3: S3Client | null = null;
function s3Client(): S3Client {
  if (!s3) {
    const { accessKeyId, secretAccessKey, ...c } = s3Config();
    s3 = new S3Client({
      ...c,
      // The browser PUTs to presigned URLs without computing the SDK's default checksum.
      requestChecksumCalculation: "WHEN_REQUIRED",
      credentials: { accessKeyId: accessKeyId!, secretAccessKey: secretAccessKey! },
    });
  }
  return s3;
}

const s3Storage: Storage = {
  async put(key, body, contentType) {
    await s3Client().send(
      new PutObjectCommand({
        Bucket: process.env.S3_BUCKET!,
        Key: key,
        Body: body,
        ContentType: contentType,
        CacheControl: key.startsWith("public/") ? "public, max-age=31536000, immutable" : "private, no-store",
      }),
    );
  },
  async get(key) {
    const r = await s3Client().send(new GetObjectCommand({ Bucket: process.env.S3_BUCKET!, Key: key }));
    return Buffer.from(await r.Body!.transformToByteArray());
  },
  async delete(key) {
    await s3Client().send(new DeleteObjectCommand({ Bucket: process.env.S3_BUCKET!, Key: key }));
  },
  async presignPut(key, contentType) {
    return getSignedUrl(s3Client(), new PutObjectCommand({ Bucket: process.env.S3_BUCKET!, Key: key, ContentType: contentType }), { expiresIn: 900 });
  },
};

export function storage(): Storage {
  if (process.env.STORAGE_DRIVER === "s3") {
    const c = s3Config();
    if (!process.env.S3_BUCKET) throw new Error("S3_BUCKET is not set");
    if (!c.accessKeyId || !c.secretAccessKey) throw new Error("S3 credentials are not set");
    return s3Storage;
  }
  if (process.env.VERCEL && process.env.NODE_ENV === "production") {
    throw new Error("Local storage is not available on Vercel. Configure STORAGE_DRIVER=s3.");
  }
  return localStorage;
}

export function storageMode(): "s3" | "local" {
  return process.env.STORAGE_DRIVER === "s3" ? "s3" : "local";
}
