"use client";
import * as React from "react";
import { Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { LIBRARY_CATEGORIES, SHAPE_LIBRARY, finalizeShape, type LibraryCategory, type LibraryShape } from "@/features/canvas/shape-library";

export const SHAPE_DRAG_TYPE = "application/x-folio-shape";

type Lib = typeof import("@excalidraw/excalidraw");
const previewCache = new Map<string, string>();

async function renderPreview(lib: Lib, shape: LibraryShape, dark: boolean): Promise<string> {
  const key = `${shape.id}:${dark ? "d" : "l"}`;
  const hit = previewCache.get(key);
  if (hit) return hit;
  const els = finalizeShape(
    lib.convertToExcalidrawElements(shape.build() as never, { regenerateIds: true }) as unknown as {
      type: string;
      x: number;
      width: number;
    }[],
    "preview",
  );
  const svg = await lib.exportToSvg({
    elements: els as never,
    appState: { exportBackground: false, exportWithDarkMode: dark, viewBackgroundColor: "transparent" } as never,
    files: null,
    exportPadding: 6,
  });
  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.outerHTML)}`;
  previewCache.set(key, url);
  return url;
}

export function ShapeLibraryPanel({
  open,
  onClose,
  onInsert,
  dark,
}: {
  open: boolean;
  onClose: () => void;
  onInsert: (shapeId: string) => void;
  dark: boolean;
}) {
  const [category, setCategory] = React.useState<LibraryCategory>("uml");
  const [query, setQuery] = React.useState("");
  const [previews, setPreviews] = React.useState<Record<string, string>>({});

  const q = query.trim().toLowerCase();
  const shapes = SHAPE_LIBRARY.filter((s) =>
    q ? `${s.name} ${s.keywords ?? ""} ${s.category}`.toLowerCase().includes(q) : s.category === category,
  );

  React.useEffect(() => {
    if (!open) return;
    let live = true;
    (async () => {
      const lib = await import("@excalidraw/excalidraw");
      for (const s of shapes) {
        if (!live) return;
        const key = `${s.id}:${dark ? "d" : "l"}`;
        if (previewCache.has(key)) {
          const url = previewCache.get(key)!;
          setPreviews((p) => (p[s.id] === url ? p : { ...p, [s.id]: url }));
          continue;
        }
        try {
          const url = await renderPreview(lib, s, dark);
          if (live) setPreviews((p) => ({ ...p, [s.id]: url }));
        } catch (e) {
          console.warn("preview failed", s.id, e);
        }
      }
    })();
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- re-render previews per visible set
  }, [open, category, q, dark]);

  if (!open) return null;
  const hint = LIBRARY_CATEGORIES.find((c) => c.id === category)?.hint;

  return (
    <aside className="flex w-[300px] shrink-0 flex-col border-l border-border bg-surface" aria-label="Shape library" data-testid="shape-library">
      <div className="flex h-11 items-center justify-between border-b border-border px-3">
        <span className="text-[13px] font-semibold">Shapes</span>
        <button onClick={onClose} className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Close shape library">
          <X className="size-4" />
        </button>
      </div>
      <div className="space-y-2 border-b border-border p-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search shapes (e.g. database, interface)"
            className="h-8 w-full rounded-md border border-input bg-surface-2 pl-8 pr-2 text-[12px] focus-visible:border-ring focus-visible:outline-none"
            data-testid="shape-search"
          />
        </div>
        {!q ? (
          <div className="grid grid-cols-4 gap-1 rounded-md bg-muted p-0.5" role="tablist">
            {LIBRARY_CATEGORIES.map((c) => (
              <button
                key={c.id}
                role="tab"
                aria-selected={category === c.id}
                onClick={() => setCategory(c.id)}
                className={cn(
                  "h-7 rounded text-[11.5px] font-medium text-muted-foreground",
                  category === c.id && "bg-surface text-foreground shadow-sm",
                )}
                data-category={c.id}
              >
                {c.label}
              </button>
            ))}
          </div>
        ) : null}
        <p className="text-[11px] leading-snug text-muted-foreground">{q ? `${shapes.length} result${shapes.length === 1 ? "" : "s"}` : hint} · click or drag onto the canvas</p>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        <ul className="grid grid-cols-2 gap-2">
          {shapes.map((s) => (
            <li key={s.id}>
              <button
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData(SHAPE_DRAG_TYPE, s.id);
                  e.dataTransfer.effectAllowed = "copy";
                }}
                onClick={() => onInsert(s.id)}
                title={`Insert ${s.name}`}
                data-shape={s.id}
                className="group flex w-full flex-col items-center gap-1 rounded-md border border-border bg-background p-2 text-center transition-colors hover:border-ring hover:bg-accent-soft/40"
              >
                <span className="flex h-16 w-full items-center justify-center">
                  {previews[s.id] ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={previews[s.id]} alt="" className="max-h-16 max-w-full object-contain" draggable={false} />
                  ) : (
                    <span className="size-8 animate-pulse rounded bg-muted" />
                  )}
                </span>
                <span className="line-clamp-2 text-[11px] leading-tight text-muted-foreground group-hover:text-foreground">{s.name}</span>
              </button>
            </li>
          ))}
        </ul>
        {shapes.length === 0 ? <p className="py-8 text-center text-[12px] text-muted-foreground">No shapes match “{query}”.</p> : null}
      </div>
    </aside>
  );
}
