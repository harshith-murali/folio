import { HttpError, json, route } from "@/lib/http";
import { requireApiUser } from "@/lib/session";
import { setThumbnail } from "@/services/attachments";

export const POST = route(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requireApiUser();
  const { id } = await ctx.params;
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) throw new HttpError(400, "Missing file");
  const att = await setThumbnail(user.id, id, file);
  return json({ thumbnailId: att.id });
});
