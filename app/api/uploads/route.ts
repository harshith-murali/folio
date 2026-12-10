import { HttpError, json, route } from "@/lib/http";
import { requireApiUser } from "@/lib/session";
import { createImageAttachment } from "@/services/attachments";

/** multipart/form-data: file=<image>, itemId=<owning canvas/document> */
export const POST = route(async (req: Request) => {
  const user = await requireApiUser();
  const form = await req.formData().catch(() => {
    throw new HttpError(400, "Expected multipart form data");
  });
  const file = form.get("file");
  const itemId = form.get("itemId");
  if (!(file instanceof File)) throw new HttpError(400, "Missing file");
  if (typeof itemId !== "string" || !itemId) throw new HttpError(400, "Missing itemId");
  const att = await createImageAttachment(user.id, itemId, file);
  return json(
    { id: att.id, url: `/api/files/${att.id}`, mimeType: att.mimeType, width: att.width, height: att.height, size: att.size },
    { status: 201 },
  );
});
