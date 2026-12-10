import { json, route } from "@/lib/http";
import { requireApiUser } from "@/lib/session";
import { duplicateItem } from "@/services/items";

export const POST = route(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requireApiUser();
  const { id } = await ctx.params;
  const copy = await duplicateItem(user.id, id);
  return json({ id: copy.id, kind: copy.kind, title: copy.title }, { status: 201 });
});
