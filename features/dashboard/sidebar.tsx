"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  FileText, Folder, FolderPlus, Home, LogOut, Monitor, Moon, MoreHorizontal, PenTool, Search, Settings, Star, Sun, Trash2, Users,
} from "lucide-react";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import { authClient } from "@/lib/auth-client";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { Logo } from "@/components/ui/logo";
import { Menu, MenuContent, MenuItem, MenuLabel, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { PromptDialog } from "@/features/dashboard/prompt-dialog";
import { CreateMenu } from "@/features/dashboard/create-menu";

type FolderRow = { id: string; name: string; itemCount: number };

const nav = [
  { href: "/home", label: "Home", icon: Home },
  { href: "/canvases", label: "Canvases", icon: PenTool },
  { href: "/documents", label: "Documents", icon: FileText },
  { href: "/favorites", label: "Favorites", icon: Star },
  { href: "/shared", label: "Shared with me", icon: Users },
  { href: "/trash", label: "Trash", icon: Trash2 },
];

export function Sidebar({ user, folders }: { user: { name: string; email: string }; folders: FolderRow[] }) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const [newFolder, setNewFolder] = React.useState(false);
  const [renaming, setRenaming] = React.useState<FolderRow | null>(null);

  // "/" jumps to search from anywhere in the dashboard.
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key !== "/" || e.metaKey || e.ctrlKey || t.closest("input, textarea, [contenteditable=true]")) return;
      e.preventDefault();
      router.push("/search");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router]);

  async function createFolder(name: string) {
    const f = await api<{ id: string }>("/api/folders", { method: "POST", json: { name } });
    router.push(`/folders/${f.id}`);
    router.refresh();
  }
  async function renameFolder(name: string) {
    if (!renaming) return;
    await api(`/api/folders/${renaming.id}`, { method: "PATCH", json: { name } });
    router.refresh();
  }
  async function deleteFolder(f: FolderRow) {
    await api(`/api/folders/${f.id}`, { method: "DELETE" });
    toast.success(`Deleted “${f.name}”`, { description: "Its items were moved back to the workspace root." });
    if (pathname === `/folders/${f.id}`) router.push("/home");
    router.refresh();
  }

  const link = (href: string, label: string, Icon: React.ComponentType<{ className?: string }>, extra?: React.ReactNode) => {
    const active = pathname === href;
    return (
      <Link
        key={href}
        href={href}
        className={cn(
          "group flex h-8 items-center gap-2.5 rounded-md px-2 text-[13px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
          active && "bg-muted font-medium text-foreground",
        )}
      >
        <Icon className="size-4 shrink-0" />
        <span className="truncate">{label}</span>
        {extra}
      </Link>
    );
  };

  return (
    <aside className="flex w-60 shrink-0 flex-col border-r border-border bg-surface-2/60">
      <div className="flex h-14 items-center justify-between px-4">
        <Link href="/home" aria-label="Folio home">
          <Logo />
        </Link>
      </div>
      <div className="px-3 pb-2">
        <CreateMenu />
      </div>
      <div className="px-3 pb-1">
        <Link
          href="/search"
          className={cn(
            "flex h-8 items-center gap-2.5 rounded-md px-2 text-[13px] text-muted-foreground hover:bg-muted hover:text-foreground",
            pathname === "/search" && "bg-muted text-foreground",
          )}
        >
          <Search className="size-4" /> Search
          <kbd className="ml-auto rounded border border-border px-1 text-[10px] text-muted-foreground">/</kbd>
        </Link>
      </div>
      <nav className="space-y-0.5 px-3">{nav.map((n) => link(n.href, n.label, n.icon))}</nav>

      <div className="mt-5 flex items-center justify-between px-5 pb-1">
        <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Folders</span>
        <button
          onClick={() => setNewFolder(true)}
          className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
          aria-label="New folder"
          title="New folder"
        >
          <FolderPlus className="size-3.5" />
        </button>
      </div>
      <div className="min-h-0 flex-1 space-y-0.5 overflow-y-auto px-3 pb-3">
        {folders.length === 0 ? (
          <button onClick={() => setNewFolder(true)} className="w-full rounded-md px-2 py-1.5 text-left text-[12px] text-muted-foreground hover:bg-muted">
            Create a folder to group related work
          </button>
        ) : null}
        {folders.map((f) => {
          const href = `/folders/${f.id}`;
          const active = pathname === href;
          return (
            <div key={f.id} className={cn("group flex items-center rounded-md hover:bg-muted", active && "bg-muted")}>
              <Link
                href={href}
                className={cn("flex h-8 min-w-0 flex-1 items-center gap-2.5 px-2 text-[13px] text-muted-foreground group-hover:text-foreground", active && "font-medium text-foreground")}
              >
                <Folder className="size-4 shrink-0" />
                <span className="truncate">{f.name}</span>
                <span className="ml-auto text-[11px] tabular-nums opacity-60 group-hover:hidden pointer-coarse:hidden">{f.itemCount || ""}</span>
              </Link>
              <Menu>
                <MenuTrigger className="mr-1 hidden rounded p-1 text-muted-foreground hover:text-foreground group-hover:block pointer-coarse:block data-[state=open]:block" aria-label={`Folder ${f.name} actions`}>
                  <MoreHorizontal className="size-3.5" />
                </MenuTrigger>
                <MenuContent align="start">
                  <MenuItem onSelect={() => setRenaming(f)}>Rename</MenuItem>
                  <MenuItem danger onSelect={() => deleteFolder(f)}>
                    Delete folder
                  </MenuItem>
                </MenuContent>
              </Menu>
            </div>
          );
        })}
      </div>

      <div className="border-t border-border p-3">
        <Menu>
          <MenuTrigger className="flex w-full items-center gap-2.5 rounded-md p-1.5 text-left hover:bg-muted" data-testid="user-menu">
            <span className="flex size-7 items-center justify-center rounded-full bg-primary text-[12px] font-semibold uppercase text-primary-foreground">
              {(user.name || user.email).slice(0, 1)}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-[13px] font-medium">{user.name}</span>
              <span className="block truncate text-[11px] text-muted-foreground">{user.email}</span>
            </span>
          </MenuTrigger>
          <MenuContent align="start" side="top" className="w-56">
            <MenuItem onSelect={() => router.push("/settings")}>
              <Settings /> Profile & settings
            </MenuItem>
            <MenuSeparator />
            <MenuLabel>Theme</MenuLabel>
            {[
              ["light", "Light", Sun],
              ["dark", "Dark", Moon],
              ["system", "System", Monitor],
            ].map(([value, label, Icon]) => {
              const I = Icon as React.ComponentType;
              return (
                <MenuItem key={value as string} onSelect={() => setTheme(value as string)} className={theme === value ? "font-medium" : ""}>
                  <I /> {label as string}
                </MenuItem>
              );
            })}
            <MenuSeparator />
            <MenuItem
              onSelect={async () => {
                await authClient.signOut();
                router.replace("/sign-in");
                router.refresh();
              }}
            >
              <LogOut /> Sign out
            </MenuItem>
          </MenuContent>
        </Menu>
      </div>

      <PromptDialog open={newFolder} onOpenChange={setNewFolder} title="New folder" label="Name" initial="" confirm="Create" onSubmit={createFolder} />
      <PromptDialog
        open={!!renaming}
        onOpenChange={(o) => !o && setRenaming(null)}
        title="Rename folder"
        label="Name"
        initial={renaming?.name ?? ""}
        confirm="Rename"
        onSubmit={renameFolder}
      />
    </aside>
  );
}
