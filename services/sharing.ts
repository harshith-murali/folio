import "server-only";
import { db } from "@/lib/db";
import { getOwnedItem } from "@/services/items";

import { SHARE_TOKEN_RE, generateShareToken } from "@/lib/tokens";

export async function getShareState(userId: string, itemId: string) {
  await getOwnedItem(userId, itemId, { allowDeleted: true });
  const link = await db.shareLink.findFirst({
    where: { itemId, revokedAt: null },
    orderBy: { createdAt: "desc" },
  });
  return link
    ? { token: link.token, enabled: link.enabled, permission: link.permission, createdAt: link.createdAt }
    : null;
}

/** Creates the item's public link, or re-enables the existing one. */
export async function enableShare(userId: string, itemId: string) {
  await getOwnedItem(userId, itemId);
  const existing = await db.shareLink.findFirst({ where: { itemId, revokedAt: null } });
  if (existing) {
    await db.shareLink.update({ where: { id: existing.id }, data: { enabled: true } });
  } else {
    await db.shareLink.create({
      data: { itemId, createdById: userId, token: generateShareToken(), permission: "VIEW" },
    });
  }
  return getShareState(userId, itemId);
}

/** Turns public access off but keeps the URL so it can be re-enabled later. */
export async function disableShare(userId: string, itemId: string) {
  await getOwnedItem(userId, itemId, { allowDeleted: true });
  await db.shareLink.updateMany({ where: { itemId, revokedAt: null }, data: { enabled: false } });
  return getShareState(userId, itemId);
}

/** Permanently kills the current URL. Enabling again issues a brand-new token. */
export async function revokeShare(userId: string, itemId: string) {
  await getOwnedItem(userId, itemId, { allowDeleted: true });
  await db.shareLink.updateMany({
    where: { itemId, revokedAt: null },
    data: { enabled: false, revokedAt: new Date() },
  });
  return null;
}

/** Resolves a public token to its item, or null when the link is disabled, revoked, expired, or the item is trashed. */
export async function resolveShareToken(token: string) {
  if (!SHARE_TOKEN_RE.test(token)) return null;
  const link = await db.shareLink.findUnique({
    where: { token },
    include: {
      item: {
        select: { id: true, kind: true, title: true, content: true, deletedAt: true, ownerId: true, lastEditedAt: true, owner: { select: { name: true } } },
      },
    },
  });
  if (!link || !link.enabled || link.revokedAt) return null;
  if (link.expiresAt && link.expiresAt < new Date()) return null;
  if (link.item.deletedAt) return null;
  db.shareLink
    .update({ where: { id: link.id }, data: { lastAccessedAt: new Date() } })
    .catch(() => {});
  return link;
}
