import { z } from "zod";
import { json, parseJson, route } from "@/lib/http";
import { requireApiUser } from "@/lib/session";
import { createItem, listItems } from "@/services/items";

export const GET = route(async (req: Request) => {
  const user = await requireApiUser();
  const sp = new URL(req.url).searchParams;
  const q = z
    .object({
      kind: z.enum(["CANVAS", "DOCUMENT"]).optional(),
      folderId: z.string().max(64).optional(),
      favorites: z.enum(["1"]).optional(),
      trash: z.enum(["1"]).optional(),
      q: z.string().max(200).optional(),
      sort: z.enum(["name", "created", "modified"]).optional(),
      order: z.enum(["asc", "desc"]).optional(),
    })
    .parse(Object.fromEntries(sp));
  const items = await listItems(user.id, { ...q, favorites: !!q.favorites, trash: !!q.trash });
  return json({ items });
});

const createSchema = z.object({
  kind: z.enum(["CANVAS", "DOCUMENT"]),
  title: z.string().max(200).optional(),
  folderId: z.string().max(64).nullish(),
  content: z.unknown().optional(),
});

export const POST = route(async (req: Request) => {
  const user = await requireApiUser();
  const body = await parseJson(req, createSchema);
  const item = await createItem(user.id, body);
  return json({ id: item.id, kind: item.kind, title: item.title }, { status: 201 });
});
