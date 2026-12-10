import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { db } from "@/lib/db";
import { HttpError } from "@/lib/http";
import { storage } from "@/lib/storage";
import { getOwnedItem } from "@/services/items";
import { detectImage, MAX_UPLOAD_BYTES } from "@/lib/images";

export async function createImageAttachment(
  userId: string,
  itemId: string | null,
  file: File,
  purpose: "IMAGE" | "THUMBNAIL" = "IMAGE",
) {
  if (itemId) await getOwnedItem(userId, itemId);
  if (file.size === 0) throw new HttpError(400, "Empty file");
  if (file.size > MAX_UPLOAD_BYTES)
    throw new HttpError(413, `Images must be smaller than ${Math.round(MAX_UPLOAD_BYTES / 1024 / 1024)} MB`);

  const buf = Buffer.from(await file.arrayBuffer());
  // Trust the bytes, not the client-supplied MIME type.
  const info = detectImage(buf);
  if (!info) throw new HttpError(415, "Only PNG, JPEG, WebP and GIF images are supported");

  const sha256 = createHash("sha256").update(buf).digest("hex");

  if (purpose === "IMAGE") {
    // Same bytes already uploaded by this user → reuse the stored object.
    const dup = await db.attachment.findFirst({
      where: { ownerId: userId, sha256, status: "READY", purpose: "IMAGE" },
    });
    if (dup) return dup;
  }

  const ext = info.mime.split("/")[1].replace("jpeg", "jpg");
  const key = `u/${userId}/${purpose === "THUMBNAIL" ? "thumbs" : "images"}/${randomBytes(16).toString("hex")}.${ext}`;
  await storage().put(key, buf, info.mime);
  try {
    return await db.attachment.create({
      data: {
        ownerId: userId,
        originItemId: itemId,
        storageKey: key,
        mimeType: info.mime,
        size: buf.length,
        width: info.width,
        height: info.height,
        sha256,
        purpose,
      },
    });
  } catch (e) {
    await storage().delete(key).catch(() => {});
    throw e;
  }
}

export async function streamAttachment(
  attachment: { id: string; storageKey: string; mimeType: string; size: number },
  cache: string,
  req?: Request,
) {
  // Attachment bytes never change for a given id, so the id is a strong ETag. Revalidation only
  // succeeds after the caller has passed the access check, which makes revocation immediate.
  const etag = `"${attachment.id}"`;
  if (req?.headers.get("if-none-match") === etag) {
    return new Response(null, { status: 304, headers: { ETag: etag, "Cache-Control": cache } });
  }
  const obj = await storage().get(attachment.storageKey);
  if (!obj) throw new HttpError(404, "File missing from storage");
  const body: BodyInit = Buffer.isBuffer(obj.body) ? new Uint8Array(obj.body) : (obj.body as ReadableStream<Uint8Array>);
  return new Response(body, {
    headers: {
      "Content-Type": attachment.mimeType,
      "Cache-Control": cache,
      ETag: etag,
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": "inline",
      "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'",
    },
  });
}

export async function setThumbnail(userId: string, itemId: string, file: File) {
  const item = await getOwnedItem(userId, itemId);
  const att = await createImageAttachment(userId, itemId, file, "THUMBNAIL");
  await db.item.update({ where: { id: itemId }, data: { thumbnailId: att.id } });
  if (item.thumbnailId && item.thumbnailId !== att.id) await deleteAttachmentIfUnused(item.thumbnailId);
  return att;
}

async function deleteAttachmentIfUnused(id: string) {
  const att = await db.attachment.findUnique({
    where: { id },
    include: { _count: { select: { refs: true, thumbnailOf: true } } },
  });
  if (!att || att.status !== "READY") return false;
  if (att._count.refs > 0 || att._count.thumbnailOf > 0) return false;
  await storage().delete(att.storageKey).catch((e) => console.warn("[storage] delete failed", e));
  await db.attachment.update({ where: { id }, data: { status: "DELETED", deletedAt: new Date() } });
  return true;
}

/**
 * Removes stored files no item (current content, retained version or thumbnail) references.
 * A grace period protects uploads whose item hasn't autosaved yet.
 */
export async function cleanupUnusedAttachments(graceMs = 24 * 60 * 60 * 1000) {
  const cutoff = new Date(Date.now() - graceMs);
  const candidates = await db.attachment.findMany({
    where: { status: "READY", createdAt: { lt: cutoff }, refs: { none: {} }, thumbnailOf: { none: {} } },
    select: { id: true },
    take: 500,
  });
  let deleted = 0;
  for (const c of candidates) if (await deleteAttachmentIfUnused(c.id)) deleted++;
  return { scanned: candidates.length, deleted };
}
