import { json, route } from "@/lib/http";
import { requireApiUser } from "@/lib/session";
import { emptyTrash } from "@/services/items";

/** Empties the trash permanently. */
export const DELETE = route(async () => {
  const user = await requireApiUser();
  return json({ deleted: await emptyTrash(user.id) });
});
