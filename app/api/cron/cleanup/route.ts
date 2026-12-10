import { HttpError, json, route } from "@/lib/http";
import { cleanupUnusedAttachments } from "@/services/attachments";

/** Daily cleanup of unreferenced uploads (Vercel Cron sends `Authorization: Bearer $CRON_SECRET`). */
export const GET = route(async (req: Request) => {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) throw new HttpError(401, "Unauthorized");
  return json(await cleanupUnusedAttachments());
});
