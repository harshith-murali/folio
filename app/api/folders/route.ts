import { z } from "zod";
import { json, parseJson, route } from "@/lib/http";
import { requireApiUser } from "@/lib/session";
import { createFolder, listFolders } from "@/services/folders";

export const GET = route(async () => {
  const user = await requireApiUser();
  return json({ folders: await listFolders(user.id) });
});

export const POST = route(async (req: Request) => {
  const user = await requireApiUser();
  const { name } = await parseJson(req, z.object({ name: z.string().max(100) }));
  const f = await createFolder(user.id, name);
  return json({ id: f.id, name: f.name }, { status: 201 });
});
