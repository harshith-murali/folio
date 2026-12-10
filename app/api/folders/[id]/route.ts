import { z } from "zod";
import { json, parseJson, route } from "@/lib/http";
import { requireApiUser } from "@/lib/session";
import { deleteFolder, renameFolder } from "@/services/folders";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = route(async (req: Request, ctx: Ctx) => {
  const user = await requireApiUser();
  const { id } = await ctx.params;
  const { name } = await parseJson(req, z.object({ name: z.string().max(100) }));
  await renameFolder(user.id, id, name);
  return json({ ok: true });
});

export const DELETE = route(async (_req: Request, ctx: Ctx) => {
  const user = await requireApiUser();
  const { id } = await ctx.params;
  await deleteFolder(user.id, id);
  return json({ ok: true });
});
