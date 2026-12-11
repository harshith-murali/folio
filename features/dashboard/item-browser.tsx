"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  ArrowDownUp, Copy, FileText, Folder, FolderInput, LayoutGrid, List, MoreHorizontal, Pencil, PenTool, RotateCcw, Share2, Star, StarOff, Trash2, X,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { cn, formatRelative } from "@/lib/utils";
import { itemHref } from "@/lib/routes";
import { Button } from "@/components/ui/button";
import {
  Menu, MenuCheckboxItem, MenuContent, MenuItem, MenuLabel, MenuSeparator, MenuSub, MenuSubContent, MenuSubTrigger, MenuTrigger,
} from "@/components/ui/menu";
import { PromptDialog } from "@/features/dashboard/prompt-dialog";
import { ShareDialog } from "@/features/sharing/share-dialog";

export type BrowserItem = {
  id: string;
  kind: "CANVAS" | "DOCUMENT";
  title: string;
  excerpt: string;
  thumbnailId: string | null;
  lastEditedAt: string;
  createdAt: string;
  deletedAt: string | null;
  favorite: boolean;
  folder: { id: string; name: string } | null;
};

type FolderOpt = { id: string; name: string };

export { itemHref };

const viewListeners = new Set<() => void>();
function readView(): "grid" | "list" {
  try {
    return localStorage.getItem("folio:view") === "list" ? "list" : "grid";
  } catch {
    return "grid";
  }
}
function useViewMode() {
  const mode = React.useSyncExternalStore(
    (l) => {
      viewListeners.add(l);
      return () => viewListeners.delete(l);
    },
    readView,
    () => "grid" as const,
  );
  const set = (m: "grid" | "list") => {
    try {
      localStorage.setItem("folio:view", m);
    } catch {}
    viewListeners.forEach((l) => l());
  };
  return [mode, set] as const;
}

export function BrowserToolbar({ showSort = true }: { showSort?: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const sort = sp.get("sort") ?? "modified";
  const order = sp.get("order") ?? (sort === "name" ? "asc" : "desc");
  const setParam = (patch: Record<string, string>) => {
    const next = new URLSearchParams(sp);
    Object.entries(patch).forEach(([k, v]) => next.set(k, v));
    router.replace(`${pathname}?${next}`);
  };
  if (!showSort) return null;
  const labels: Record<string, string> = { modified: "Last modified", created: "Date created", name: "Name" };
  return (
    <Menu>
      <MenuTrigger asChild>
        <Button variant="ghost" size="sm" data-testid="sort-menu">
          <ArrowDownUp /> {labels[sort]}
        </Button>
      </MenuTrigger>
      <MenuContent align="end" className="w-48">
        <MenuLabel>Sort by</MenuLabel>
        {Object.entries(labels).map(([k, l]) => (
          <MenuCheckboxItem key={k} checked={sort === k} onCheckedChange={() => setParam({ sort: k, order: k === "name" ? "asc" : "desc" })}>
            {l}
          </MenuCheckboxItem>
        ))}
        <MenuSeparator />
        <MenuCheckboxItem checked={order === "asc"} onCheckedChange={() => setParam({ sort, order: "asc" })}>
          Ascending
        </MenuCheckboxItem>
        <MenuCheckboxItem checked={order === "desc"} onCheckedChange={() => setParam({ sort, order: "desc" })}>
          Descending
        </MenuCheckboxItem>
      </MenuContent>
    </Menu>
  );
}

export function ItemBrowser({
  items,
  folders,
  mode = "normal",
  empty,
  toolbar = true,
}: {
  items: BrowserItem[];
  folders: FolderOpt[];
  mode?: "normal" | "trash";
  empty: React.ReactNode;
  toolbar?: boolean;
}) {
  const router = useRouter();
  const [view, setView] = useViewMode();
  const [renaming, setRenaming] = React.useState<BrowserItem | null>(null);
  const [sharing, setSharing] = React.useState<BrowserItem | null>(null);

  const run = async (fn: () => Promise<unknown>, success?: string) => {
    try {
      await fn();
      if (success) toast.success(success);
      router.refresh();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };
  const patch = (i: BrowserItem, body: object) => api(`/api/items/${i.id}`, { method: "PATCH", json: body });

  const actions = (i: BrowserItem) =>
    mode === "trash" ? (
      <>
        <MenuItem onSelect={() => run(() => patch(i, { trashed: false }), "Restored")}>
          <RotateCcw /> Restore
        </MenuItem>
        <MenuItem danger onSelect={() => run(() => api(`/api/items/${i.id}`, { method: "DELETE" }), "Deleted permanently")}>
          <X /> Delete forever
        </MenuItem>
      </>
    ) : (
      <>
        <MenuItem onSelect={() => setRenaming(i)}>
          <Pencil /> Rename
        </MenuItem>
        <MenuItem
          onSelect={() =>
            run(async () => {
              await api(`/api/items/${i.id}/duplicate`, { method: "POST" });
            }, "Duplicated")
          }
        >
          <Copy /> Duplicate
        </MenuItem>
        <MenuItem onSelect={() => run(() => patch(i, { favorite: !i.favorite }))}>
          {i.favorite ? <StarOff /> : <Star />} {i.favorite ? "Remove from favorites" : "Add to favorites"}
        </MenuItem>
        <MenuSub>
          <MenuSubTrigger>
            <FolderInput /> Move to
          </MenuSubTrigger>
          <MenuSubContent className="max-h-72 w-52 overflow-y-auto">
            <MenuItem disabled={!i.folder} onSelect={() => run(() => patch(i, { folderId: null }), "Moved to workspace root")}>
              <LayoutGrid /> Workspace root
            </MenuItem>
            {folders.length ? <MenuSeparator /> : null}
            {folders.map((f) => (
              <MenuItem key={f.id} disabled={i.folder?.id === f.id} onSelect={() => run(() => patch(i, { folderId: f.id }), `Moved to ${f.name}`)}>
                <Folder /> <span className="truncate">{f.name}</span>
              </MenuItem>
            ))}
            {folders.length === 0 ? <div className="px-2 py-1.5 text-[12px] text-muted-foreground">No folders yet</div> : null}
          </MenuSubContent>
        </MenuSub>
        <MenuItem onSelect={() => setSharing(i)}>
          <Share2 /> Share
        </MenuItem>
        <MenuSeparator />
        <MenuItem danger onSelect={() => run(() => patch(i, { trashed: true }), "Moved to trash")}>
          <Trash2 /> Move to trash
        </MenuItem>
      </>
    );

  const menu = (i: BrowserItem, className?: string) => (
    <Menu>
      <MenuTrigger
        className={cn("rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground data-[state=open]:bg-muted", className)}
        aria-label={`Actions for ${i.title}`}
        data-testid="item-actions"
        onClick={(e) => e.stopPropagation()}
      >
        <MoreHorizontal className="size-4" />
      </MenuTrigger>
      <MenuContent align="end" className="w-52">
        {actions(i)}
      </MenuContent>
    </Menu>
  );

  const Icon = ({ kind, className }: { kind: string; className?: string }) =>
    kind === "CANVAS" ? <PenTool className={className} /> : <FileText className={className} />;

  const open = (i: BrowserItem) => (mode === "trash" ? undefined : itemHref(i));

  return (
    <div>
      {toolbar ? (
        <div className="mb-3 flex items-center justify-end gap-1">
          <BrowserToolbar />
          <div className="ml-1 flex rounded-md border border-border p-0.5">
            <button
              aria-label="Grid view"
              onClick={() => setView("grid")}
              className={cn("rounded p-1 text-muted-foreground", view === "grid" && "bg-muted text-foreground")}
            >
              <LayoutGrid className="size-3.5" />
            </button>
            <button
              aria-label="List view"
              onClick={() => setView("list")}
              className={cn("rounded p-1 text-muted-foreground", view === "list" && "bg-muted text-foreground")}
            >
              <List className="size-3.5" />
            </button>
          </div>
        </div>
      ) : null}

      {items.length === 0 ? (
        empty
      ) : view === "grid" ? (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-4" data-testid="item-grid">
          {items.map((i) => {
            const href = open(i);
            const Inner = (
              <>
                <div className="relative aspect-[16/10] overflow-hidden border-b border-border bg-surface-2">
                  {i.kind === "CANVAS" ? (
                    i.thumbnailId ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={`/api/files/${i.thumbnailId}`} alt="" className="size-full object-contain p-3 dark:invert-[0.88] dark:hue-rotate-180" loading="lazy" />
                    ) : (
                      <div className="flex size-full items-center justify-center bg-[radial-gradient(var(--border-strong)_1px,transparent_1px)] [background-size:14px_14px]">
                        <PenTool className="size-5 text-muted-foreground/60" />
                      </div>
                    )
                  ) : (
                    <div className="size-full overflow-hidden bg-surface px-4 pt-3.5">
                      <div className="mb-1.5 truncate text-[11px] font-semibold text-foreground/80">{i.title}</div>
                      <p className="line-clamp-5 text-[10.5px] leading-[1.55] text-muted-foreground">{i.excerpt || "Empty document"}</p>
                    </div>
                  )}
                  {i.favorite ? <Star className="absolute right-2 top-2 size-3.5 fill-warning text-warning" /> : null}
                </div>
                <div className="flex items-center gap-2 px-3 py-2.5">
                  <Icon kind={i.kind} className="size-3.5 shrink-0 text-muted-foreground" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[13px] font-medium" data-testid="item-title">
                      {i.title}
                    </div>
                    <div className="truncate text-[11px] text-muted-foreground">
                      {mode === "trash" ? `Deleted ${formatRelative(i.deletedAt!)}` : `Edited ${formatRelative(i.lastEditedAt)}`}
                      {i.folder ? ` · ${i.folder.name}` : ""}
                    </div>
                  </div>
                </div>
              </>
            );
            return (
              <li key={i.id} className="group relative overflow-hidden rounded-lg border border-border bg-surface transition-shadow hover:shadow-pop" data-testid="item-card" data-kind={i.kind}>
                {href ? (
                  <Link href={href} className="block">
                    {Inner}
                  </Link>
                ) : (
                  <div>{Inner}</div>
                )}
                <div className="absolute bottom-2.5 right-2 opacity-0 transition-opacity group-hover:opacity-100 pointer-coarse:opacity-100 has-[[data-state=open]]:opacity-100">
                  {menu(i)}
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="overflow-hidden rounded-lg border border-border bg-surface">
          <table className="w-full text-[13px]">
            <thead className="border-b border-border bg-surface-2 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-3 py-2 font-medium">Name</th>
                <th className="hidden px-3 py-2 font-medium md:table-cell">Folder</th>
                <th className="px-3 py-2 font-medium">{mode === "trash" ? "Deleted" : "Modified"}</th>
                <th className="hidden px-3 py-2 font-medium lg:table-cell">Created</th>
                <th className="w-10" />
              </tr>
            </thead>
            <tbody>
              {items.map((i) => (
                <tr
                  key={i.id}
                  className={cn("border-b border-border last:border-0 hover:bg-surface-2", mode !== "trash" && "cursor-pointer")}
                  onClick={() => mode !== "trash" && router.push(itemHref(i))}
                  data-testid="item-row"
                >
                  <td className="px-3 py-2">
                    <span className="flex items-center gap-2">
                      <Icon kind={i.kind} className="size-3.5 shrink-0 text-muted-foreground" />
                      <span className="truncate font-medium">{i.title}</span>
                      {i.favorite ? <Star className="size-3 fill-warning text-warning" /> : null}
                    </span>
                  </td>
                  <td className="hidden px-3 py-2 text-muted-foreground md:table-cell">{i.folder?.name ?? "—"}</td>
                  <td className="px-3 py-2 text-muted-foreground">{formatRelative(mode === "trash" ? i.deletedAt! : i.lastEditedAt)}</td>
                  <td className="hidden px-3 py-2 text-muted-foreground lg:table-cell">{new Date(i.createdAt).toLocaleDateString()}</td>
                  <td className="px-2 py-1 text-right" onClick={(e) => e.stopPropagation()}>
                    {menu(i)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <PromptDialog
        open={!!renaming}
        onOpenChange={(o) => !o && setRenaming(null)}
        title="Rename"
        label="Title"
        initial={renaming?.title ?? ""}
        confirm="Rename"
        onSubmit={async (title) => {
          await patch(renaming!, { title });
          router.refresh();
        }}
      />
      {sharing ? <ShareDialog itemId={sharing.id} title={sharing.title} open onOpenChange={(o) => !o && setSharing(null)} /> : null}
    </div>
  );
}

export function EmptyState({ icon, title, body, action }: { icon: React.ReactNode; title: string; body: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border-strong px-6 py-16 text-center" data-testid="empty-state">
      <div className="mb-3 flex size-10 items-center justify-center rounded-md border border-border bg-surface text-muted-foreground">{icon}</div>
      <h3 className="text-sm font-semibold">{title}</h3>
      <p className="mt-1 max-w-sm text-[13px] text-muted-foreground">{body}</p>
      {action ? <div className="mt-4 flex gap-2">{action}</div> : null}
    </div>
  );
}
