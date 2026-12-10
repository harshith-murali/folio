import { z } from "zod";
import { json, parseJson, route } from "@/lib/http";
import { requireApiUser } from "@/lib/session";
import { disableShare, enableShare, getShareState, revokeShare } from "@/services/sharing";

type Ctx = { params: Promise<{ id: string }> };

export const GET = route(async (_req: Request, ctx: Ctx) => {
  const user = await requireApiUser();
  const { id } = await ctx.params;
  return json({ share: await getShareState(user.id, id) }, { headers: { "Cache-Control": "no-store" } });
});

const actionSchema = z.object({ action: z.enum(["enable", "disable", "revoke"]) });

export const POST = route(async (req: Request, ctx: Ctx) => {
  const user = await requireApiUser();
  const { id } = await ctx.params;
  const { action } = await parseJson(req, actionSchema);
  const share =
    action === "enable"
      ? await enableShare(user.id, id)
      : action === "disable"
        ? await disableShare(user.id, id)
        : await revokeShare(user.id, id);
  return json({ share });
});
