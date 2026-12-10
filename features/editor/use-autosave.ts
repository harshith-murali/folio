"use client";
import * as React from "react";
import { ApiError } from "@/lib/api";

export type SaveStatus = "saved" | "dirty" | "saving" | "offline" | "error" | "conflict";

/** Returned by getContent when the content can't be persisted yet (e.g. image uploads still running). */
export const NOT_READY = Symbol("not-ready");

type Options = {
  itemId: string;
  initialVersion: number;
  initialSavedAt: string;
  getContent: () => unknown | typeof NOT_READY;
  getTitle: () => string;
  /** Wait for this much idle time after the last change… */
  debounceMs?: number;
  /** …but never let unsaved changes sit longer than this while editing continuously. */
  maxWaitMs?: number;
  onSaved?: (version: number) => void;
};

const backupKey = (id: string) => `folio:backup:${id}`;

export type LocalBackup = { content: unknown; title: string; baseVersion: number; at: number };

export function readBackup(itemId: string): LocalBackup | null {
  try {
    const raw = localStorage.getItem(backupKey(itemId));
    return raw ? (JSON.parse(raw) as LocalBackup) : null;
  } catch {
    return null;
  }
}

export function clearBackup(itemId: string) {
  try {
    localStorage.removeItem(backupKey(itemId));
  } catch {}
}

/**
 * Debounced, conflict-safe autosave. PostgreSQL is the source of truth; localStorage only keeps
 * a crash/offline backup of unsaved edits, cleared after every successful save.
 */
export function useAutosave(opts: Options) {
  const o = React.useRef(opts);
  React.useLayoutEffect(() => {
    o.current = opts;
  });

  const [status, setStatus] = React.useState<SaveStatus>("saved");
  const [lastSavedAt, setLastSavedAt] = React.useState<Date>(() => new Date(opts.initialSavedAt));
  const [error, setError] = React.useState<string | null>(null);

  const version = React.useRef(opts.initialVersion);
  const dirty = React.useRef(false);
  const saving = React.useRef(false);
  const conflict = React.useRef(false);
  const debounceTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const maxWaitTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const retryTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const retryDelay = React.useRef(1000);
  const backupTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  // Lets timers re-enter `save` without the callback referring to itself.
  const saveRef = React.useRef<(force?: boolean) => Promise<void>>(async () => {});

  const clearTimers = () => {
    if (debounceTimer.current) clearTimeout(debounceTimer.current);
    if (maxWaitTimer.current) clearTimeout(maxWaitTimer.current);
    debounceTimer.current = maxWaitTimer.current = null;
  };

  const writeBackup = React.useCallback(() => {
    if (backupTimer.current) return;
    backupTimer.current = setTimeout(() => {
      backupTimer.current = null;
      if (!dirty.current) return;
      const content = o.current.getContent();
      if (content === NOT_READY) return;
      try {
        localStorage.setItem(
          backupKey(o.current.itemId),
          JSON.stringify({ content, title: o.current.getTitle(), baseVersion: version.current, at: Date.now() } satisfies LocalBackup),
        );
      } catch {
        /* quota exceeded — the server copy is still authoritative */
      }
    }, 800);
  }, []);

  const save = React.useCallback(async (force = false): Promise<void> => {
    if (saving.current || (conflict.current && !force)) return;
    clearTimers();
    if (retryTimer.current) clearTimeout(retryTimer.current);
    const content = o.current.getContent();
    if (content === NOT_READY) {
      // Try again shortly; uploads finish in the background.
      debounceTimer.current = setTimeout(() => void saveRef.current(), 600);
      return;
    }
    saving.current = true;
    dirty.current = false;
    setStatus("saving");
    try {
      const res = await fetch(`/api/items/${o.current.itemId}/content`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content, baseVersion: version.current, title: o.current.getTitle(), force }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new ApiError(res.status, data.error ?? res.statusText, data);
      version.current = data.version;
      conflict.current = false;
      retryDelay.current = 1000;
      setLastSavedAt(new Date(data.lastEditedAt));
      setError(null);
      o.current.onSaved?.(data.version);
      if (dirty.current) {
        setStatus("dirty");
        debounceTimer.current = setTimeout(() => void saveRef.current(), o.current.debounceMs ?? 1000);
      } else {
        setStatus("saved");
        clearBackup(o.current.itemId);
      }
    } catch (e) {
      dirty.current = true;
      const err = e as ApiError;
      if (err.status === 409) {
        conflict.current = true;
        setStatus("conflict");
        setError("This item was changed in another tab or device.");
      } else if (err.status === 0 || err.status === undefined || err.status >= 500 || err.status === 429 || !navigator.onLine) {
        setStatus(navigator.onLine ? "error" : "offline");
        setError(navigator.onLine ? "Couldn't reach the server. Retrying…" : "You're offline. Changes are kept locally and will sync.");
        retryTimer.current = setTimeout(() => void saveRef.current(), retryDelay.current);
        retryDelay.current = Math.min(retryDelay.current * 2, 30_000);
      } else {
        setStatus("error");
        setError(err.message || "Save failed");
      }
      writeBackup();
    } finally {
      saving.current = false;
    }
  }, [writeBackup]);
  React.useLayoutEffect(() => {
    saveRef.current = save;
  }, [save]);

  const markDirty = React.useCallback(() => {
    dirty.current = true;
    if (conflict.current) return;
    setStatus((s) => (s === "saving" || s === "offline" || s === "error" ? s : "dirty"));
    writeBackup();
    if (saving.current) return; // the in-flight save reschedules when it finishes
    if (debounceTimer.current) clearTimeout(debounceTimer.current);
    debounceTimer.current = setTimeout(() => void save(), o.current.debounceMs ?? 1000);
    if (!maxWaitTimer.current) maxWaitTimer.current = setTimeout(() => void save(), o.current.maxWaitMs ?? 5000);
  }, [save, writeBackup]);

  const flush = React.useCallback(() => {
    if (dirty.current && !saving.current) void save();
  }, [save]);

  React.useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") flush();
    };
    const onOnline = () => flush();
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!dirty.current && !saving.current) return;
      const content = o.current.getContent();
      if (content !== NOT_READY) {
        const body = JSON.stringify({ content, baseVersion: version.current, title: o.current.getTitle() });
        try {
          localStorage.setItem(
            backupKey(o.current.itemId),
            JSON.stringify({ content, title: o.current.getTitle(), baseVersion: version.current, at: Date.now() }),
          );
        } catch {}
        // keepalive requests are capped at 64 KB; larger scenes rely on the local backup.
        if (body.length < 60_000) {
          fetch(`/api/items/${o.current.itemId}/content`, { method: "POST", body, keepalive: true, headers: { "Content-Type": "application/json" } }).catch(() => {});
        }
      }
      e.preventDefault();
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("online", onOnline);
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("beforeunload", onBeforeUnload);
    };
  }, [flush]);

  React.useEffect(
    () => () => {
      clearTimers();
      if (retryTimer.current) clearTimeout(retryTimer.current);
      if (backupTimer.current) clearTimeout(backupTimer.current);
    },
    [],
  );

  return {
    status,
    error,
    lastSavedAt,
    markDirty,
    flush,
    saveNow: () => save(),
    overwrite: () => save(true),
    getVersion: () => version.current,
    setVersion: (v: number) => {
      version.current = v;
      conflict.current = false;
    },
  };
}
