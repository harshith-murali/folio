"use client";
import * as React from "react";
import Link from "next/link";
import { AlertTriangle, ArrowLeft, Check, CloudOff, History, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { cn, formatRelative } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Tip } from "@/components/ui/tooltip";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import type { SaveStatus } from "@/features/editor/use-autosave";

export function BackLink() {
  return (
    <Tip label="Back to workspace">
      <Link href="/home" className="flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Back to workspace">
        <ArrowLeft className="size-4" />
      </Link>
    </Tip>
  );
}

export function TitleInput({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <input
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter") (e.target as HTMLInputElement).blur();
      }}
      placeholder={placeholder}
      maxLength={200}
      aria-label="Title"
      data-testid="item-title-input"
      className="h-8 min-w-0 max-w-[40ch] flex-1 truncate rounded-md bg-transparent px-2 text-[14px] font-medium outline-none hover:bg-muted focus:bg-muted"
    />
  );
}

export function SaveIndicator({
  status,
  lastSavedAt,
  error,
  onRetry,
  onOverwrite,
  onReload,
  uploading,
}: {
  status: SaveStatus;
  lastSavedAt: Date;
  error: string | null;
  onRetry: () => void;
  onOverwrite: () => void;
  onReload: () => void;
  uploading?: number;
}) {
  const [, force] = React.useReducer((x) => x + 1, 0);
  React.useEffect(() => {
    const t = setInterval(force, 30_000);
    return () => clearInterval(t);
  }, []);

  if (status === "conflict") {
    return (
      <div className="flex items-center gap-1.5 rounded-md border border-warning/40 bg-warning/10 px-2 py-1 text-[12px]" data-testid="save-status" data-status="conflict">
        <AlertTriangle className="size-3.5 text-warning" />
        <span>Changed elsewhere</span>
        <button className="font-medium underline-offset-2 hover:underline" onClick={onReload}>
          Reload
        </button>
        <span className="text-muted-foreground">·</span>
        <button className="font-medium underline-offset-2 hover:underline" onClick={onOverwrite}>
          Keep mine
        </button>
      </div>
    );
  }
  const body =
    uploading && uploading > 0 ? (
      <>
        <Spinner className="size-3" /> Uploading {uploading} image{uploading > 1 ? "s" : ""}…
      </>
    ) : status === "saving" ? (
      <>
        <Spinner className="size-3" /> <span className="max-sm:hidden">Saving…</span>
      </>
    ) : status === "dirty" ? (
      <>
        <span className="size-1.5 rounded-full bg-muted-foreground/60" /> <span className="max-sm:hidden">Unsaved changes</span>
      </>
    ) : status === "offline" ? (
      <>
        <CloudOff className="size-3.5" /> Offline — saved locally
      </>
    ) : status === "error" ? (
      <>
        <AlertTriangle className="size-3.5 text-danger" />
        <span title={error ?? undefined}>Save failed</span>
        <button className="font-medium text-foreground underline-offset-2 hover:underline" onClick={onRetry}>
          Retry
        </button>
      </>
    ) : (
      <>
        <Check className="size-3.5 text-success" /> <span className="max-sm:hidden">Saved {formatRelative(lastSavedAt)}</span>
      </>
    );
  return (
    <div
      className={cn("flex items-center gap-1.5 whitespace-nowrap px-1 text-[12px] text-muted-foreground")}
      data-testid="save-status"
      data-status={uploading ? "uploading" : status}
      title={`Last saved ${lastSavedAt.toLocaleString()}`}
    >
      {body}
    </div>
  );
}

export function RecoveryBanner({ at, onRestore, onDiscard }: { at: number; onRestore: () => void; onDiscard: () => void }) {
  return (
    <div className="pointer-events-auto flex items-center gap-3 rounded-md border border-border bg-surface px-3 py-2 text-[13px] shadow-pop">
      <RotateCcw className="size-4 text-accent" />
      <span>
        Recovered unsaved changes from {formatRelative(at)}.
      </span>
      <Button size="sm" variant="primary" onClick={onRestore}>
        Restore
      </Button>
      <Button size="sm" variant="ghost" onClick={onDiscard}>
        Discard
      </Button>
    </div>
  );
}

type VersionRow = { id: string; version: number; title: string; reason: "AUTO" | "MANUAL" | "RESTORE"; createdAt: string };

export function VersionHistoryDialog({
  itemId,
  open,
  onOpenChange,
  beforeRestore,
}: {
  itemId: string;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  beforeRestore: () => Promise<void>;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Version history" description="Snapshots are taken automatically every 10 minutes of editing, or on demand." className="max-w-lg">
        {open ? <VersionList itemId={itemId} beforeRestore={beforeRestore} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function VersionList({ itemId, beforeRestore }: { itemId: string; beforeRestore: () => Promise<void> }) {
  const [versions, setVersions] = React.useState<VersionRow[] | null>(null);
  const load = React.useCallback(
    () => api<{ versions: VersionRow[] }>(`/api/items/${itemId}/versions`).then((r) => setVersions(r.versions)),
    [itemId],
  );
  React.useEffect(() => {
    void load();
  }, [load]);

  return (
    <>
        <div className="mb-3 flex justify-end">
          <Button
            size="sm"
            onClick={async () => {
              await beforeRestore();
              await api(`/api/items/${itemId}/versions`, { method: "POST" });
              toast.success("Version saved");
              load();
            }}
          >
            <History /> Save current version
          </Button>
        </div>
        <div className="max-h-80 overflow-y-auto rounded-md border border-border">
          {versions === null ? (
            <div className="flex h-20 items-center justify-center">
              <Spinner />
            </div>
          ) : versions.length === 0 ? (
            <p className="p-4 text-[13px] text-muted-foreground">No versions yet.</p>
          ) : (
            <ul>
              {versions.map((v) => (
                <li key={v.id} className="flex items-center gap-3 border-b border-border px-3 py-2 text-[13px] last:border-0">
                  <div className="min-w-0 flex-1">
                    <div className="font-medium">{new Date(v.createdAt).toLocaleString()}</div>
                    <div className="text-[12px] text-muted-foreground">
                      {v.reason === "MANUAL" ? "Saved manually" : v.reason === "RESTORE" ? "Before a restore" : "Autosnapshot"} · {v.title}
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={async () => {
                      await beforeRestore();
                      await api(`/api/items/${itemId}/versions/${v.id}`, { method: "POST" });
                      toast.success("Version restored");
                      window.location.reload();
                    }}
                  >
                    Restore
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
    </>
  );
}

export function UploadTray({ uploads, onRetry }: { uploads: { id: string; name: string; progress: number; error?: string }[]; onRetry?: (id: string) => void }) {
  if (!uploads.length) return null;
  return (
    <div className="pointer-events-auto w-64 space-y-2 rounded-md border border-border bg-surface p-3 shadow-pop" data-testid="upload-tray">
      {uploads.map((u) => (
        <div key={u.id} className="text-[12px]">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate">{u.name}</span>
            {u.error ? (
              onRetry ? (
                <button className="shrink-0 font-medium text-danger hover:underline" onClick={() => onRetry(u.id)}>
                  Retry
                </button>
              ) : (
                <span className="shrink-0 text-danger">Failed</span>
              )
            ) : (
              <span className="shrink-0 tabular-nums text-muted-foreground">{Math.round(u.progress * 100)}%</span>
            )}
          </div>
          <div className="mt-1 h-1 overflow-hidden rounded-full bg-muted">
            <div className={cn("h-full transition-[width]", u.error ? "bg-danger" : "bg-accent")} style={{ width: `${Math.max(4, u.progress * 100)}%` }} />
          </div>
          {u.error ? <div className="mt-0.5 text-danger">{u.error}</div> : null}
        </div>
      ))}
    </div>
  );
}
