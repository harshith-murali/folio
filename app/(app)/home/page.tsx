import Link from "next/link";
import { FileText, PenTool } from "lucide-react";
import { requirePageUser } from "@/lib/session";
import { listItems } from "@/services/items";
import { listFolders } from "@/services/folders";
import { formatRelative } from "@/lib/utils";
import { EmptyState, ItemBrowser } from "@/features/dashboard/item-browser";
import { itemHref } from "@/lib/routes";
import { PageShell, toBrowserItems } from "@/features/dashboard/page-shell";
import { QuickStart } from "@/features/dashboard/new-buttons";

export const metadata = { title: "Home" };

export default async function HomePage() {
  const user = await requirePageUser();
  const [canvases, docs, recent, folders] = await Promise.all([
    listItems(user.id, { kind: "CANVAS", limit: 8 }),
    listItems(user.id, { kind: "DOCUMENT", limit: 8 }),
    listItems(user.id, { limit: 8 }),
    listFolders(user.id),
  ]);
  const first = user.name.split(" ")[0];
  const isNew = recent.length === 0;

  return (
    <PageShell title={isNew ? `Welcome, ${first}` : `Good to see you, ${first}`} subtitle={isNew ? "Start with a blank canvas or a document." : undefined}>
      <QuickStart />

      {isNew ? (
        <div className="mt-10">
          <EmptyState
            icon={<PenTool className="size-4" />}
            title="Your workspace is empty"
            body="Everything you create is private and saved automatically. Paste screenshots straight into a canvas or a document with ⌘V / Ctrl+V."
          />
        </div>
      ) : (
        <div className="mt-10 grid gap-10 xl:grid-cols-[1fr_260px]">
          <div className="min-w-0 space-y-10">
            <section>
              <SectionTitle title="Recent canvases" href="/canvases" />
              <ItemBrowser
                toolbar={false}
                items={toBrowserItems(canvases.slice(0, 4))}
                folders={folders}
                empty={<EmptyState icon={<PenTool className="size-4" />} title="No canvases yet" body="Sketch, diagram and paste screenshots on an infinite board." />}
              />
            </section>
            <section>
              <SectionTitle title="Recent documents" href="/documents" />
              <ItemBrowser
                toolbar={false}
                items={toBrowserItems(docs.slice(0, 4))}
                folders={folders}
                empty={<EmptyState icon={<FileText className="size-4" />} title="No documents yet" body="Write notes and docs with headings, code, tables and images." />}
              />
            </section>
          </div>
          <aside>
            <h2 className="mb-3 text-[13px] font-semibold">Recent activity</h2>
            <ol className="space-y-0.5" data-testid="recent-activity">
              {recent.map((i) => (
                <li key={i.id}>
                  <Link href={itemHref(i)} className="flex items-center gap-2.5 rounded-md px-2 py-1.5 hover:bg-muted">
                    {i.kind === "CANVAS" ? <PenTool className="size-3.5 shrink-0 text-muted-foreground" /> : <FileText className="size-3.5 shrink-0 text-muted-foreground" />}
                    <span className="min-w-0 flex-1 truncate text-[13px]">{i.title}</span>
                    <span className="shrink-0 text-[11px] text-muted-foreground">{formatRelative(i.lastEditedAt)}</span>
                  </Link>
                </li>
              ))}
            </ol>
          </aside>
        </div>
      )}
    </PageShell>
  );
}

function SectionTitle({ title, href }: { title: string; href: string }) {
  return (
    <div className="mb-3 flex items-center justify-between">
      <h2 className="text-[13px] font-semibold">{title}</h2>
      <Link href={href} className="text-[12px] text-muted-foreground hover:text-foreground">
        View all
      </Link>
    </div>
  );
}
