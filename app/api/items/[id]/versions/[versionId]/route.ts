import { json, route } from "@/lib/http";
import { requireApiUser } from "@/lib/session";
import { restoreVersion } from "@/services/items";

/** POST restores this version as the current content. */
export const POST = route(async (_req: Request, ctx: { params: Promise<{ id: string; versionId: string }> }) => {
  const user = await requireApiUser();
  const { id, versionId } = await ctx.params;
  const res = await restoreVersion(user.id, id, versionId);
  return json({ version: res.version });
});
