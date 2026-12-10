import { Trash2 } from "lucide-react";
import { requirePageUser } from "@/lib/session";
import { listItems } from "@/services/items";
import { listFolders } from "@/services/folders";
import { EmptyState, ItemBrowser } from "@/features/dashboard/item-browser";
import { PageShell, parseSort, toBrowserItems, type SortParams } from "@/features/dashboard/page-shell";
import { EmptyTrashButton } from "@/features/dashboard/empty-trash";

export const metadata = { title: "Trash" };

export default async function Page({ searchParams }: { searchParams: Promise<SortParams> }) {
  const user = await requirePageUser();
  const [items, folders] = await Promise.all([listItems(user.id, { trash: true, ...parseSort(await searchParams) }), listFolders(user.id)]);
  return (
    <PageShell
      title="Trash"
      subtitle="Trashed items stop being shared immediately. Restore them, or delete them forever."
      actions={items.length ? <EmptyTrashButton count={items.length} /> : null}
    >
      <ItemBrowser
        mode="trash"
        items={toBrowserItems(items)}
        folders={folders}
        empty={<EmptyState icon={<Trash2 className="size-4" />} title="Trash is empty" body="Deleted canvases and documents land here first, so you can restore them." />}
      />
    </PageShell>
  );
}
