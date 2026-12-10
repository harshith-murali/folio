import { PenTool } from "lucide-react";
import { requirePageUser } from "@/lib/session";
import { listItems } from "@/services/items";
import { listFolders } from "@/services/folders";
import { EmptyState, ItemBrowser } from "@/features/dashboard/item-browser";
import { PageShell, parseSort, toBrowserItems, type SortParams } from "@/features/dashboard/page-shell";
import { NewButtons } from "@/features/dashboard/new-buttons";

export const metadata = { title: "Canvases" };

export default async function Page({ searchParams }: { searchParams: Promise<SortParams> }) {
  const user = await requirePageUser();
  const [items, folders] = await Promise.all([listItems(user.id, { kind: "CANVAS", ...parseSort(await searchParams) }), listFolders(user.id)]);
  return (
    <PageShell title="Canvases" actions={<NewButtons kinds={["CANVAS"]} />}>
      <ItemBrowser
        items={toBrowserItems(items)}
        folders={folders}
        empty={<EmptyState icon={<PenTool className="size-4" />} title="No canvases yet" body="Draw, diagram and paste screenshots on an infinite board." action={<NewButtons kinds={["CANVAS"]} />} />}
      />
    </PageShell>
  );
}
