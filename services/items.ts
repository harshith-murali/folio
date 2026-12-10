import "server-only";
import { Prisma, type ItemKind } from "@prisma/client";
import { db } from "@/lib/db";
import { HttpError } from "@/lib/http";
import {
  MAX_CONTENT_BYTES,
  emptyCanvas,
  emptyDocument,
  extractAttachmentIds,
  extractExcerpt,
  parseContent,
  sanitizeDocument,
  type DocumentContent,
} from "@/lib/content";
import { getPersonalWorkspace } from "@/lib/session";

/** Minimum gap between automatic version snapshots of one item. */
const AUTO_VERSION_INTERVAL_MS = 10 * 60 * 1000;
const MAX_VERSIONS_PER_ITEM = 50;

export const itemListSelect = {
  id: true,
  kind: true,
  title: true,
  excerpt: true,
  folderId: true,
  thumbnailId: true,
  lastEditedAt: true,
  createdAt: true,
  updatedAt: true,
  deletedAt: true,
  folder: { select: { id: true, name: true } },
} satisfies Prisma.ItemSelect;

export type ItemSummary = Prisma.ItemGetPayload<{ select: typeof itemListSelect }> & { favorite: boolean };

export type ListFilter = {
  kind?: ItemKind;
  folderId?: string;
  favorites?: boolean;
  trash?: boolean;
  q?: string;
  sort?: "name" | "created" | "modified";
  order?: "asc" | "desc";
  limit?: number;
};

export async function listItems(userId: string, f: ListFilter = {}): Promise<ItemSummary[]> {
  const where: Prisma.ItemWhereInput = {
    ownerId: userId,
    deletedAt: f.trash ? { not: null } : null,
    ...(f.kind ? { kind: f.kind } : {}),
    ...(f.folderId ? { folderId: f.folderId } : {}),
    ...(f.favorites ? { favorites: { some: { userId } } } : {}),
    ...(f.q
      ? {
          OR: [
            { title: { contains: f.q, mode: "insensitive" } },
            { excerpt: { contains: f.q, mode: "insensitive" } },
          ],
        }
      : {}),
  };
  const order = f.order ?? (f.sort === "name" ? "asc" : "desc");
  const orderBy: Prisma.ItemOrderByWithRelationInput =
    f.sort === "name"
      ? { title: order }
      : f.sort === "created"
        ? { createdAt: order }
        : f.trash
          ? { deletedAt: order }
          : { lastEditedAt: order };
  const rows = await db.item.findMany({
    where,
    orderBy: [orderBy, { id: "asc" }],
    take: Math.min(f.limit ?? 200, 500),
    select: { ...itemListSelect, favorites: { where: { userId }, select: { userId: true } } },
  });
  return rows.map(({ favorites, ...r }) => ({ ...r, favorite: favorites.length > 0 }));
}

export async function getOwnedItem(userId: string, id: string, opts: { allowDeleted?: boolean } = {}) {
  const item = await db.item.findFirst({ where: { id, ownerId: userId } });
  if (!item) throw new HttpError(404, "Not found");
  if (item.deletedAt && !opts.allowDeleted) throw new HttpError(410, "This item is in the trash");
  return item;
}

async function assertFolder(userId: string, folderId: string | null | undefined) {
  if (!folderId) return;
  const f = await db.folder.findFirst({ where: { id: folderId, ownerId: userId }, select: { id: true } });
  if (!f) throw new HttpError(400, "Folder not found");
}

export async function createItem(
  userId: string,
  input: { kind: ItemKind; title?: string; folderId?: string | null; content?: unknown },
) {
  await assertFolder(userId, input.folderId);
  const ws = await getPersonalWorkspace(userId);
  const content = input.content ?? (input.kind === "CANVAS" ? emptyCanvas() : emptyDocument());
  const parsed = parseContent(input.kind, content);
  const item = await db.item.create({
    data: {
      kind: input.kind,
      title: input.title?.trim() || (input.kind === "CANVAS" ? "Untitled canvas" : "Untitled document"),
      ownerId: userId,
      workspaceId: ws.id,
      folderId: input.folderId ?? null,
      content: parsed as Prisma.InputJsonValue,
      excerpt: extractExcerpt(input.kind, parsed),
    },
  });
  await syncAttachmentRefs(db, item.id, userId);
  return item;
}

export async function updateItemMeta(
  userId: string,
  id: string,
  patch: { title?: string; folderId?: string | null; favorite?: boolean },
) {
  await getOwnedItem(userId, id, { allowDeleted: true });
  if (patch.folderId !== undefined) await assertFolder(userId, patch.folderId);
  if (patch.favorite !== undefined) {
    if (patch.favorite) {
      await db.favorite.upsert({
        where: { userId_itemId: { userId, itemId: id } },
        create: { userId, itemId: id },
        update: {},
      });
    } else {
      await db.favorite.deleteMany({ where: { userId, itemId: id } });
    }
  }
  const data: Prisma.ItemUpdateInput = {};
  if (patch.title !== undefined) data.title = patch.title.trim().slice(0, 200) || "Untitled";
  if (patch.folderId !== undefined)
    data.folder = patch.folderId ? { connect: { id: patch.folderId } } : { disconnect: true };
  if (Object.keys(data).length) await db.item.update({ where: { id }, data });
}

export async function trashItem(userId: string, id: string) {
  await getOwnedItem(userId, id, { allowDeleted: true });
  await db.item.update({ where: { id }, data: { deletedAt: new Date() } });
  // Public links stop resolving immediately because shared items must not be in the trash.
}

export async function restoreItem(userId: string, id: string) {
  await getOwnedItem(userId, id, { allowDeleted: true });
  await db.item.update({ where: { id }, data: { deletedAt: null } });
}

export async function deleteItemForever(userId: string, id: string) {
  const item = await getOwnedItem(userId, id, { allowDeleted: true });
  if (!item.deletedAt) throw new HttpError(400, "Move the item to the trash first");
  await db.item.delete({ where: { id } });
  // Attachments that are now unreferenced are removed by the cleanup job.
}

export async function emptyTrash(userId: string) {
  const { count } = await db.item.deleteMany({ where: { ownerId: userId, deletedAt: { not: null } } });
  return count;
}

export async function duplicateItem(userId: string, id: string) {
  const src = await getOwnedItem(userId, id);
  const copy = await db.item.create({
    data: {
      kind: src.kind,
      title: `${src.title} (copy)`.slice(0, 200),
      ownerId: userId,
      workspaceId: src.workspaceId,
      folderId: src.folderId,
      content: src.content as Prisma.InputJsonValue,
      excerpt: src.excerpt,
      thumbnailId: null,
      contentSize: src.contentSize,
    },
  });
  await syncAttachmentRefs(db, copy.id, userId);
  return copy;
}

type Tx = Prisma.TransactionClient | typeof db;

/**
 * Recompute which attachments an item keeps alive: its current content plus every retained
 * version. Only attachments owned by the item's owner are accepted, so a crafted payload can't
 * reference (and later publicly share) somebody else's file.
 */
export async function syncAttachmentRefs(tx: Tx, itemId: string, ownerId: string) {
  const item = await tx.item.findUniqueOrThrow({
    where: { id: itemId },
    select: { kind: true, content: true, versions: { select: { attachmentIds: true } } },
  });
  const wanted = new Set(extractAttachmentIds(item.kind, item.content));
  for (const v of item.versions) v.attachmentIds.forEach((a) => wanted.add(a));
  const valid = wanted.size
    ? await tx.attachment.findMany({
        where: { id: { in: [...wanted] }, ownerId, status: "READY" },
        select: { id: true },
      })
    : [];
  const validIds = valid.map((a) => a.id);
  await tx.attachmentRef.deleteMany({ where: { itemId, attachmentId: { notIn: validIds } } });
  if (validIds.length) {
    await tx.attachmentRef.createMany({
      data: validIds.map((attachmentId) => ({ attachmentId, itemId })),
      skipDuplicates: true,
    });
  }
}

export async function saveContent(
  userId: string,
  id: string,
  input: { content: unknown; baseVersion: number; title?: string; force?: boolean },
) {
  const item = await getOwnedItem(userId, id);
  let parsed = parseContent(item.kind, input.content);
  if (item.kind === "DOCUMENT") parsed = sanitizeDocument(parsed as DocumentContent);
  const serialized = JSON.stringify(parsed);
  if (serialized.length > MAX_CONTENT_BYTES) throw new HttpError(413, "Content is too large");

  const now = new Date();
  return db.$transaction(async (tx) => {
    const data: Prisma.ItemUpdateManyMutationInput = {
      content: parsed as Prisma.InputJsonValue,
      excerpt: extractExcerpt(item.kind, parsed),
      contentSize: serialized.length,
      lastEditedAt: now,
      version: { increment: 1 },
      ...(input.title !== undefined ? { title: input.title.trim().slice(0, 200) || "Untitled" } : {}),
    };
    // Optimistic concurrency: only write if nobody else saved since the client loaded.
    const res = await tx.item.updateMany({
      where: { id, ownerId: userId, deletedAt: null, ...(input.force ? {} : { version: input.baseVersion }) },
      data,
    });
    if (res.count === 0) {
      const current = await tx.item.findUnique({ where: { id }, select: { version: true, lastEditedAt: true } });
      throw new HttpError(409, "This item was changed somewhere else", {
        currentVersion: current?.version,
        lastEditedAt: current?.lastEditedAt,
      });
    }
    const updated = await tx.item.findUniqueOrThrow({
      where: { id },
      select: { version: true, lastEditedAt: true, title: true },
    });

    const last = await tx.itemVersion.findFirst({ where: { itemId: id }, orderBy: { createdAt: "desc" } });
    if (!last || now.getTime() - last.createdAt.getTime() > AUTO_VERSION_INTERVAL_MS) {
      await snapshot(tx, id, userId, updated.version, updated.title, parsed, "AUTO");
    }
    await syncAttachmentRefs(tx, id, userId);
    return updated;
  });
}

async function snapshot(
  tx: Tx,
  itemId: string,
  userId: string,
  version: number,
  title: string,
  content: unknown,
  reason: "AUTO" | "MANUAL" | "RESTORE",
) {
  const kind = (await tx.item.findUniqueOrThrow({ where: { id: itemId }, select: { kind: true } })).kind;
  await tx.itemVersion.create({
    data: {
      itemId,
      version,
      title,
      content: content as Prisma.InputJsonValue,
      attachmentIds: extractAttachmentIds(kind, content),
      reason,
      createdById: userId,
    },
  });
  const extra = await tx.itemVersion.findMany({
    where: { itemId },
    orderBy: { createdAt: "desc" },
    skip: MAX_VERSIONS_PER_ITEM,
    select: { id: true },
  });
  if (extra.length) await tx.itemVersion.deleteMany({ where: { id: { in: extra.map((e) => e.id) } } });
}

export async function listVersions(userId: string, id: string) {
  await getOwnedItem(userId, id, { allowDeleted: true });
  return db.itemVersion.findMany({
    where: { itemId: id },
    orderBy: { createdAt: "desc" },
    select: { id: true, version: true, title: true, reason: true, createdAt: true },
  });
}

export async function createManualVersion(userId: string, id: string) {
  const item = await getOwnedItem(userId, id);
  await db.$transaction(async (tx) => {
    await snapshot(tx, id, userId, item.version, item.title, item.content, "MANUAL");
    await syncAttachmentRefs(tx, id, userId);
  });
}

export async function restoreVersion(userId: string, id: string, versionId: string) {
  const item = await getOwnedItem(userId, id);
  const v = await db.itemVersion.findFirst({ where: { id: versionId, itemId: id } });
  if (!v) throw new HttpError(404, "Version not found");
  return db.$transaction(async (tx) => {
    // Keep the pre-restore state so a restore can itself be undone.
    await snapshot(tx, id, userId, item.version, item.title, item.content, "RESTORE");
    const updated = await tx.item.update({
      where: { id },
      data: {
        content: v.content as Prisma.InputJsonValue,
        title: v.title,
        excerpt: extractExcerpt(item.kind, v.content),
        version: { increment: 1 },
        lastEditedAt: new Date(),
      },
      select: { version: true },
    });
    await syncAttachmentRefs(tx, id, userId);
    return updated;
  });
}
