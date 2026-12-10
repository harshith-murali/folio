import { Star } from "lucide-react";
import { requirePageUser } from "@/lib/session";
import { listItems } from "@/services/items";
import { listFolders } from "@/services/folders";
import { EmptyState, ItemBrowser } from "@/features/dashboard/item-browser";
import { PageShell, parseSort, toBrowserItems, type SortParams } from "@/features/dashboard/page-shell";

export const metadata = { title: "Favorites" };

export default async function Page({ searchParams }: { searchParams: Promise<SortParams> }) {
  const user = await requirePageUser();
  const [items, folders] = await Promise.all([listItems(user.id, { favorites: true, ...parseSort(await searchParams) }), listFolders(user.id)]);
  return (
    <PageShell title="Favorites">
      <ItemBrowser
        items={toBrowserItems(items)}
        folders={folders}
        empty={<EmptyState icon={<Star className="size-4" />} title="No favorites" body="Star canvases and documents you come back to often — they'll show up here." />}
      />
    </PageShell>
  );
}
