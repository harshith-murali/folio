import "server-only";
import { db } from "@/lib/db";
import { HttpError } from "@/lib/http";
import { getPersonalWorkspace } from "@/lib/session";

export async function listFolders(userId: string) {
  const folders = await db.folder.findMany({
    where: { ownerId: userId },
    orderBy: { name: "asc" },
    select: { id: true, name: true, parentId: true, _count: { select: { items: { where: { deletedAt: null } } } } },
  });
  return folders.map(({ _count, ...f }) => ({ ...f, itemCount: _count.items }));
}

export async function getOwnedFolder(userId: string, id: string) {
  const f = await db.folder.findFirst({ where: { id, ownerId: userId } });
  if (!f) throw new HttpError(404, "Folder not found");
  return f;
}

export async function createFolder(userId: string, name: string) {
  const ws = await getPersonalWorkspace(userId);
  return db.folder.create({ data: { name: name.trim().slice(0, 100) || "New folder", ownerId: userId, workspaceId: ws.id } });
}

export async function renameFolder(userId: string, id: string, name: string) {
  await getOwnedFolder(userId, id);
  return db.folder.update({ where: { id }, data: { name: name.trim().slice(0, 100) || "Untitled folder" } });
}

/** Deleting a folder keeps its items: they move back to the root. */
export async function deleteFolder(userId: string, id: string) {
  await getOwnedFolder(userId, id);
  await db.$transaction([
    db.item.updateMany({ where: { folderId: id, ownerId: userId }, data: { folderId: null } }),
    db.folder.delete({ where: { id } }),
  ]);
}
