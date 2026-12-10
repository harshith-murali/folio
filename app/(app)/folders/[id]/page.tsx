import { notFound } from "next/navigation";
import { Folder } from "lucide-react";
import { requirePageUser } from "@/lib/session";
import { db } from "@/lib/db";
import { listItems } from "@/services/items";
import { listFolders } from "@/services/folders";
import { EmptyState, ItemBrowser } from "@/features/dashboard/item-browser";
import { PageShell, parseSort, toBrowserItems, type SortParams } from "@/features/dashboard/page-shell";
import { NewButtons } from "@/features/dashboard/new-buttons";

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SortParams> }) {
  const user = await requirePageUser();
  const { id } = await params;
  const folder = await db.folder.findFirst({ where: { id, ownerId: user.id } });
  if (!folder) notFound();
  const [items, folders] = await Promise.all([listItems(user.id, { folderId: id, ...parseSort(await searchParams) }), listFolders(user.id)]);
  return (
    <PageShell title={folder.name} subtitle="Folder" actions={<NewButtons folderId={id} />}>
      <ItemBrowser
        items={toBrowserItems(items)}
        folders={folders}
        empty={<EmptyState icon={<Folder className="size-4" />} title="This folder is empty" body="Create something here, or use “Move to” on any canvas or document." action={<NewButtons folderId={id} />} />}
      />
    </PageShell>
  );
}
