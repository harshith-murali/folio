"use client";
import * as React from "react";
import { Copy, MoreHorizontal, Trash2 } from "lucide-react";
import type { ExcalidrawImperativeAPI, AppState } from "@excalidraw/excalidraw/types";
import { sceneBounds } from "@/features/canvas/canvas-scrollbars";

type Box = { left: number; top: number; right: number; bottom: number };
type Pos = { left: number; top: number; box: Box };

const BTN = 36;
const PAD = 3;
const WIDTH = BTN * 3 + PAD * 2 + 2;
const HEIGHT = BTN + PAD * 2 + 2;
const GAP = 8;

/** Hide while the user is in the middle of something: drawing, dragging, resizing, typing… */
function busy(s: AppState) {
  return !!(
    s.newElement ||
    s.multiElement ||
    s.selectionElement ||
    s.selectedElementsAreBeingDragged ||
    s.resizingElement ||
    s.isResizing ||
    s.isRotating ||
    s.editingTextElement ||
    s.editingLinearElement ||
    s.croppingElementId ||
    s.contextMenu ||
    s.openDialog ||
    s.viewModeEnabled
  );
}

// Same platform test Excalidraw uses to decide between ⌘ and Ctrl (iPadOS reports "MacIntel").
const isApple = () => /Mac|iPod|iPhone|iPad/.test(navigator.platform);

/**
 * A small toolbar that floats beside the current selection — Duplicate, Delete and More — so
 * everything works by touch alone (iPad, phones) as well as with a mouse. Actions are sent to
 * Excalidraw as its own keyboard shortcuts / context menu, so they behave exactly like the
 * built-in commands: bound text and arrows are handled, and every change can be undone.
 */
export function SelectionActions({ api, host }: { api: ExcalidrawImperativeAPI | null; host: HTMLElement | null }) {
  const [pos, setPos] = React.useState<Pos | null>(null);

  React.useEffect(() => {
    if (!api || !host) return;
    let raf = 0;
    const update = () => {
      const s = api.getAppState();
      const ids = s.selectedElementIds;
      const selected = Object.keys(ids).length ? api.getSceneElements().filter((e) => ids[e.id]) : [];
      const b = selected.length && !busy(s) ? sceneBounds(selected) : null;
      if (!b) return setPos(null);
      const z = s.zoom.value;
      const box: Box = { left: (b[0] + s.scrollX) * z, top: (b[1] + s.scrollY) * z, right: (b[2] + s.scrollX) * z, bottom: (b[3] + s.scrollY) * z };
      // Prefer just outside the top-right corner, clear of the resize and rotation handles;
      // fall back to the left side / below when the selection is near the canvas edge.
      const w = host.clientWidth, h = host.clientHeight;
      let left = box.right + GAP;
      if (left + WIDTH > w - 20) left = box.left - WIDTH - GAP;
      if (left < 8) left = Math.min(Math.max(8, box.right - WIDTH), w - WIDTH - 20);
      let top = box.top - HEIGHT - GAP;
      if (top < 8) top = Math.min(box.bottom + GAP, h - HEIGHT - 20);
      setPos({ left, top: Math.max(8, top), box });
    };
    const schedule = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(update);
    };
    schedule();
    const off = api.onChange(schedule);
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(raf);
      off();
      window.removeEventListener("resize", schedule);
    };
  }, [api, host]);

  if (!pos || !host) return null;

  const container = () => host.querySelector<HTMLElement>(".excalidraw");
  const key = (k: string, mod = false) => {
    const m = mod ? (isApple() ? { metaKey: true } : { ctrlKey: true }) : {};
    const c = container();
    c?.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true, ...m }));
    // Keep keyboard shortcuts (⌘Z, Delete…) working after a click here.
    c?.focus({ preventScroll: true });
  };
  // Opens Excalidraw's element menu (copy, paste, layers, group, flip, lock, link…) just inside
  // the selection's top-right corner, right next to this toolbar.
  const more = () => {
    const canvas = host.querySelector<HTMLCanvasElement>("canvas.interactive");
    if (!canvas) return;
    const r = host.getBoundingClientRect();
    const { box } = pos;
    const inset = Math.min(6, (box.right - box.left) / 2, (box.bottom - box.top) / 2);
    canvas.dispatchEvent(
      new MouseEvent("contextmenu", { bubbles: true, cancelable: true, button: 2, clientX: r.left + box.right - inset, clientY: r.top + box.top + inset }),
    );
  };

  const btn = "flex size-9 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground active:bg-muted";
  return (
    <div
      role="toolbar"
      aria-label="Selection actions"
      onPointerDown={(e) => e.stopPropagation()}
      // Don't take keyboard focus away from the canvas.
      onMouseDown={(e) => e.preventDefault()}
      style={{ left: pos.left, top: pos.top }}
      className="absolute z-[4] flex items-center gap-0.5 rounded-lg border border-border bg-surface p-[3px] shadow-pop"
      data-testid="selection-toolbar"
    >
      <button type="button" className={btn} onClick={() => key("d", true)} aria-label="Duplicate" title="Duplicate" data-testid="selection-duplicate">
        <Copy className="size-4" />
      </button>
      <button
        type="button"
        className={`${btn} hover:bg-danger/10 hover:text-danger active:bg-danger/10`}
        onClick={() => key("Delete")}
        aria-label="Delete"
        title="Delete"
        data-testid="selection-delete"
      >
        <Trash2 className="size-4" />
      </button>
      <button type="button" className={btn} onClick={more} aria-label="More actions" title="More: copy, layers, group, lock…" data-testid="selection-more">
        <MoreHorizontal className="size-4" />
      </button>
    </div>
  );
}
