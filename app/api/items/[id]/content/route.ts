import { z } from "zod";
import { json, parseJson, route } from "@/lib/http";
import { requireApiUser } from "@/lib/session";
import { getOwnedItem, saveContent } from "@/services/items";

type Ctx = { params: Promise<{ id: string }> };

export const GET = route(async (_req: Request, ctx: Ctx) => {
  const user = await requireApiUser();
  const { id } = await ctx.params;
  const item = await getOwnedItem(user.id, id);
  return json(
    { id: item.id, kind: item.kind, title: item.title, content: item.content, version: item.version, lastEditedAt: item.lastEditedAt },
    { headers: { "Cache-Control": "no-store" } },
  );
});

const saveSchema = z.object({
  content: z.unknown(),
  baseVersion: z.number().int().nonnegative(),
  title: z.string().max(200).optional(),
  force: z.boolean().optional(),
});

/** Debounced autosave target. Returns 409 when the stored version moved on (another tab/device). */
export const PUT = route(async (req: Request, ctx: Ctx) => {
  const user = await requireApiUser();
  const { id } = await ctx.params;
  const body = await parseJson(req, saveSchema);
  const saved = await saveContent(user.id, id, body);
  return json({ version: saved.version, lastEditedAt: saved.lastEditedAt });
});

// sendBeacon/keepalive on tab close uses POST.
export const POST = PUT;
