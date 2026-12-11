"use client";
import * as React from "react";
import { createPortal } from "react-dom";
import { SlidersHorizontal, X } from "lucide-react";

const STORAGE_KEY = "folio:canvas-properties-hidden";

function readHidden() {
  try {
    return localStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

const listeners = new Set<() => void>();
let memory: boolean | null = null; // used when localStorage is unavailable

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

/** Whether the canvas properties panel is closed. Remembered per browser. */
export function usePropertiesHidden() {
  const hidden = React.useSyncExternalStore(subscribe, () => memory ?? readHidden(), () => false);
  const update = React.useCallback((v: boolean) => {
    memory = v;
    try {
      localStorage.setItem(STORAGE_KEY, v ? "1" : "0");
    } catch {
      // Storage can be unavailable (private mode); the choice then lasts for this visit only.
    }
    listeners.forEach((l) => l());
  }, []);
  return [hidden, update] as const;
}

/**
 * Puts a close button on Excalidraw's properties panel (stroke, background, width…), and a small
 * "Properties" button in its place while it's closed. The panel itself is hidden with CSS via the
 * `folio-props-hidden` class on the canvas host, so Excalidraw keeps full control of its contents.
 */
export function PropertiesToggle({ host, hidden, onHiddenChange }: { host: HTMLElement | null; hidden: boolean; onHiddenChange: (v: boolean) => void }) {
  const [section, setSection] = React.useState<HTMLElement | null>(null);
  const [panelWidth, setPanelWidth] = React.useState(0);

  React.useEffect(() => {
    if (!host) return;
    const find = () => {
      const s = host.querySelector<HTMLElement>("section.selected-shape-actions");
      setSection((prev) => (prev === s ? prev : s));
    };
    find();
    const mo = new MutationObserver(find);
    mo.observe(host, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, [host]);

  // The panel is absolutely positioned inside a zero-size wrapper, so the close button is placed
  // from the panel's measured width rather than from the wrapper's edge.
  React.useEffect(() => {
    const panel = section?.querySelector<HTMLElement>(".App-menu__left");
    if (!panel) return;
    const ro = new ResizeObserver(() => {
      if (panel.offsetWidth) setPanelWidth(panel.offsetWidth);
    });
    ro.observe(panel);
    return () => ro.disconnect();
  }, [section]);

  if (!section) return null;
  return createPortal(
    hidden ? (
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => onHiddenChange(false)}
        className="folio-props-open pointer-events-auto flex h-9 items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 text-[12px] font-medium text-muted-foreground shadow-pop hover:text-foreground"
        aria-label="Show properties"
        title="Show properties"
        data-testid="properties-open"
      >
        <SlidersHorizontal className="size-3.5" /> Properties
      </button>
    ) : (
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => onHiddenChange(true)}
        style={{ left: Math.max(0, panelWidth - 30) }}
        className="folio-props-close pointer-events-auto absolute top-1.5 z-10 flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
        aria-label="Close properties"
        title="Close properties"
        data-testid="properties-close"
      >
        <X className="size-3.5" />
      </button>
    ),
    section,
  );
}
