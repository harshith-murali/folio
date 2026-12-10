import type { ItemSummary } from "@/services/items";
import type { BrowserItem } from "@/features/dashboard/item-browser";

export function PageShell({ title, subtitle, actions, children }: { title: string; subtitle?: React.ReactNode; actions?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-6xl px-8 pb-16 pt-8">
      <div className="mb-6 flex items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold tracking-tight" data-testid="page-title">
            {title}
          </h1>
          {subtitle ? <p className="mt-1 text-[13px] text-muted-foreground">{subtitle}</p> : null}
        </div>
        {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
      </div>
      {children}
    </div>
  );
}

export function toBrowserItems(items: ItemSummary[]): BrowserItem[] {
  return items.map((i) => ({
    id: i.id,
    kind: i.kind,
    title: i.title,
    excerpt: i.excerpt,
    thumbnailId: i.thumbnailId,
    lastEditedAt: i.lastEditedAt.toISOString(),
    createdAt: i.createdAt.toISOString(),
    deletedAt: i.deletedAt?.toISOString() ?? null,
    favorite: i.favorite,
    folder: i.folder,
  }));
}

export type SortParams = { sort?: string; order?: string };

export function parseSort(sp: SortParams) {
  const sort = sp.sort === "name" || sp.sort === "created" ? sp.sort : "modified";
  const order = sp.order === "asc" || sp.order === "desc" ? sp.order : undefined;
  return { sort, order } as { sort: "name" | "created" | "modified"; order?: "asc" | "desc" };
}
