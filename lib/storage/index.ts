import "server-only";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

/**
 * Object storage abstraction. Binaries never go to PostgreSQL and are never served from a
 * public bucket URL: every read is proxied through an authorizing route handler
 * (/api/files/[id] for owners, /api/share/[token]/files/[id] for public links).
 */
export interface StorageDriver {
  readonly name: string;
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  get(key: string): Promise<{ body: ReadableStream<Uint8Array> | Buffer; contentType?: string } | null>;
  delete(key: string): Promise<void>;
}

class LocalDriver implements StorageDriver {
  readonly name = "local";
  constructor(private root: string) {}
  private resolve(key: string) {
    const p = path.resolve(this.root, key);
    if (!p.startsWith(path.resolve(this.root) + path.sep)) throw new Error("Invalid storage key");
    return p;
  }
  async put(key: string, body: Buffer) {
    const p = this.resolve(key);
    await mkdir(path.dirname(p), { recursive: true });
    await writeFile(p, body);
  }
  async get(key: string) {
    try {
      return { body: await readFile(this.resolve(key)) };
    } catch {
      return null;
    }
  }
  async delete(key: string) {
    await rm(this.resolve(key), { force: true });
  }
}

class VercelBlobDriver implements StorageDriver {
  readonly name = "vercel-blob";
  async put(key: string, body: Buffer, contentType: string) {
    const { put } = await import("@vercel/blob");
    await put(key, body, { access: "private", contentType, addRandomSuffix: false });
  }
  async get(key: string) {
    const { get } = await import("@vercel/blob");
    const res = await get(key, { access: "private" });
    if (!res || res.statusCode !== 200) return null;
    return { body: res.stream };
  }
  async delete(key: string) {
    const { del } = await import("@vercel/blob");
    await del(key);
  }
}

class S3Driver implements StorageDriver {
  readonly name = "r2";
  private clientPromise: Promise<import("@aws-sdk/client-s3").S3Client>;
  constructor(private bucket: string) {
    this.clientPromise = import("@aws-sdk/client-s3").then(
      ({ S3Client }) =>
        new S3Client({
          region: process.env.R2_REGION ?? "auto",
          endpoint:
            process.env.R2_ENDPOINT ??
            (process.env.R2_ACCOUNT_ID ? `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com` : undefined),
          credentials: {
            accessKeyId: process.env.R2_ACCESS_KEY_ID!,
            secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
          },
        }),
    );
  }
  async put(key: string, body: Buffer, contentType: string) {
    const { PutObjectCommand } = await import("@aws-sdk/client-s3");
    await (await this.clientPromise).send(
      new PutObjectCommand({ Bucket: this.bucket, Key: key, Body: body, ContentType: contentType }),
    );
  }
  async get(key: string) {
    const { GetObjectCommand } = await import("@aws-sdk/client-s3");
    try {
      const out = await (await this.clientPromise).send(new GetObjectCommand({ Bucket: this.bucket, Key: key }));
      if (!out.Body) return null;
      return { body: out.Body.transformToWebStream() as ReadableStream<Uint8Array>, contentType: out.ContentType };
    } catch (e) {
      if ((e as { name?: string }).name === "NoSuchKey") return null;
      throw e;
    }
  }
  async delete(key: string) {
    const { DeleteObjectCommand } = await import("@aws-sdk/client-s3");
    await (await this.clientPromise).send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }
}

let driver: StorageDriver | undefined;

export function storage(): StorageDriver {
  if (driver) return driver;
  const explicit = process.env.STORAGE_DRIVER;
  if (explicit === "vercel-blob" || (!explicit && process.env.BLOB_READ_WRITE_TOKEN)) {
    driver = new VercelBlobDriver();
  } else if (explicit === "r2" || (!explicit && process.env.R2_BUCKET)) {
    if (!process.env.R2_BUCKET) throw new Error("R2_BUCKET is not set");
    driver = new S3Driver(process.env.R2_BUCKET);
  } else {
    if (process.env.VERCEL) {
      throw new Error(
        "No object storage configured. Set BLOB_READ_WRITE_TOKEN (Vercel Blob) or R2_* variables — the Vercel filesystem is not persistent.",
      );
    }
    driver = new LocalDriver(process.env.LOCAL_STORAGE_DIR ?? path.join(process.cwd(), ".data", "uploads"));
  }
  return driver;
}
