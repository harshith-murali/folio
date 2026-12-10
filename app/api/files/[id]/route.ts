import { db } from "@/lib/db";
import { HttpError, route } from "@/lib/http";
import { requireApiUser } from "@/lib/session";
import { streamAttachment } from "@/services/attachments";

/** Owner-only file access. Content is immutable per id, so it can be cached privately. */
export const GET = route(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requireApiUser();
  const { id } = await ctx.params;
  const att = await db.attachment.findFirst({ where: { id, ownerId: user.id, status: "READY" } });
  if (!att) throw new HttpError(404, "Not found");
  return streamAttachment(att, "private, max-age=31536000, immutable", req);
});
