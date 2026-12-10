import { FileText } from "lucide-react";
import { requirePageUser } from "@/lib/session";
import { listItems } from "@/services/items";
import { listFolders } from "@/services/folders";
import { EmptyState, ItemBrowser } from "@/features/dashboard/item-browser";
import { PageShell, parseSort, toBrowserItems, type SortParams } from "@/features/dashboard/page-shell";
import { NewButtons } from "@/features/dashboard/new-buttons";

export const metadata = { title: "Documents" };

export default async function Page({ searchParams }: { searchParams: Promise<SortParams> }) {
  const user = await requirePageUser();
  const [items, folders] = await Promise.all([listItems(user.id, { kind: "DOCUMENT", ...parseSort(await searchParams) }), listFolders(user.id)]);
  return (
    <PageShell title="Documents" actions={<NewButtons kinds={["DOCUMENT"]} />}>
      <ItemBrowser
        items={toBrowserItems(items)}
        folders={folders}
        empty={<EmptyState icon={<FileText className="size-4" />} title="No documents yet" body="Write notes, specs and meeting notes with code, tables and screenshots." action={<NewButtons kinds={["DOCUMENT"]} />} />}
      />
    </PageShell>
  );
}
