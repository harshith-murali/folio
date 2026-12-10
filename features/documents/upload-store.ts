"use client";
/** In-memory state for images being uploaded into a document (preview + progress), keyed by uploadId. */

export type UploadState = { previewUrl: string; progress: number; error?: string; file: Blob };

const state = new Map<string, UploadState>();
const listeners = new Set<() => void>();
let version = 0;

export const uploadStore = {
  get: (id: string | null | undefined) => (id ? state.get(id) : undefined),
  set(id: string, patch: Partial<UploadState> & ({ previewUrl: string; file: Blob } | object)) {
    const prev = state.get(id);
    state.set(id, { ...(prev as UploadState), ...(patch as UploadState) });
    version++;
    listeners.forEach((l) => l());
  },
  delete(id: string) {
    const prev = state.get(id);
    if (prev) setTimeout(() => URL.revokeObjectURL(prev.previewUrl), 10_000);
    state.delete(id);
    version++;
    listeners.forEach((l) => l());
  },
  /** Uploads still running (failed ones don't block saving — they are dropped from the saved content). */
  pendingCount: () => [...state.values()].filter((s) => !s.error).length,
  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
  snapshot: () => version,
};
