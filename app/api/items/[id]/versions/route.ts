import { json, route } from "@/lib/http";
import { requireApiUser } from "@/lib/session";
import { createManualVersion, listVersions } from "@/services/items";

type Ctx = { params: Promise<{ id: string }> };

export const GET = route(async (_req: Request, ctx: Ctx) => {
  const user = await requireApiUser();
  const { id } = await ctx.params;
  return json({ versions: await listVersions(user.id, id) });
});

export const POST = route(async (_req: Request, ctx: Ctx) => {
  const user = await requireApiUser();
  const { id } = await ctx.params;
  await createManualVersion(user.id, id);
  return json({ ok: true }, { status: 201 });
});
