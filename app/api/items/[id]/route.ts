import { z } from "zod";
import { json, parseJson, route } from "@/lib/http";
import { requireApiUser } from "@/lib/session";
import { deleteItemForever, restoreItem, trashItem, updateItemMeta } from "@/services/items";

type Ctx = { params: Promise<{ id: string }> };

const patchSchema = z.object({
  title: z.string().max(200).optional(),
  folderId: z.string().max(64).nullable().optional(),
  favorite: z.boolean().optional(),
  trashed: z.boolean().optional(),
});

export const PATCH = route(async (req: Request, ctx: Ctx) => {
  const user = await requireApiUser();
  const { id } = await ctx.params;
  const body = await parseJson(req, patchSchema);
  if (body.trashed === true) await trashItem(user.id, id);
  if (body.trashed === false) await restoreItem(user.id, id);
  await updateItemMeta(user.id, id, body);
  return json({ ok: true });
});

/** Permanent delete — only allowed for items already in the trash. */
export const DELETE = route(async (_req: Request, ctx: Ctx) => {
  const user = await requireApiUser();
  const { id } = await ctx.params;
  await deleteItemForever(user.id, id);
  return json({ ok: true });
});
