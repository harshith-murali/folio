import { db } from "@/lib/db";
import { HttpError, route } from "@/lib/http";
import { resolveShareToken } from "@/services/sharing";
import { streamAttachment } from "@/services/attachments";

/**
 * Public image access for a shared item. The file must be referenced by the shared item and
 * belong to its owner; nothing else is reachable through a token. Browsers must revalidate on
 * every view (cheap 304s), so a revoked link stops serving images immediately.
 */
export const GET = route(async (req: Request, ctx: { params: Promise<{ token: string; id: string }> }) => {
  const { token, id } = await ctx.params;
  const link = await resolveShareToken(token);
  if (!link) throw new HttpError(404, "Not found");
  const att = await db.attachment.findFirst({
    where: { id, ownerId: link.item.ownerId, status: "READY", refs: { some: { itemId: link.item.id } } },
  });
  if (!att) throw new HttpError(404, "Not found");
  return streamAttachment(att, "private, no-cache", req);
});
