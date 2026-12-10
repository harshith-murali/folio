import { Search } from "lucide-react";
import { requirePageUser } from "@/lib/session";
import { listItems } from "@/services/items";
import { listFolders } from "@/services/folders";
import { EmptyState, ItemBrowser } from "@/features/dashboard/item-browser";
import { PageShell, parseSort, toBrowserItems, type SortParams } from "@/features/dashboard/page-shell";
import { SearchBox } from "@/features/dashboard/search-box";

export const metadata = { title: "Search" };

export default async function Page({ searchParams }: { searchParams: Promise<SortParams & { q?: string }> }) {
  const user = await requirePageUser();
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, 200);
  const [items, folders] = await Promise.all([q ? listItems(user.id, { q, ...parseSort(sp) }) : Promise.resolve([]), listFolders(user.id)]);
  return (
    <PageShell title="Search">
      <SearchBox initial={q} />
      <div className="mt-6">
        {q ? (
          <ItemBrowser
            items={toBrowserItems(items)}
            folders={folders}
            empty={<EmptyState icon={<Search className="size-4" />} title={`No results for “${q}”`} body="Search matches titles and the text inside canvases and documents." />}
          />
        ) : (
          <p className="text-[13px] text-muted-foreground">Search titles and the text inside your canvases and documents.</p>
        )}
      </div>
    </PageShell>
  );
}
