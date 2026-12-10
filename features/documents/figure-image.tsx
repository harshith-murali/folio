"use client";
import * as React from "react";
import { Node, mergeAttributes } from "@tiptap/core";
import { TextSelection } from "@tiptap/pm/state";
import { NodeViewWrapper, ReactNodeViewRenderer, type ReactNodeViewProps } from "@tiptap/react";
import { AlignCenter, AlignLeft, AlignRight, ImageOff, RefreshCw, Replace, Trash2, Type } from "lucide-react";
import { cn } from "@/lib/utils";
import { uploadStore } from "@/features/documents/upload-store";

export type FigureAlign = "left" | "center" | "right";

export type FigureImageOptions = {
  /** Builds the URL an attachment is served from (owner route or public share route). */
  resolveSrc: (attachmentId: string) => string;
  onReplace?: (uploadTarget: { getPos: () => number | undefined }) => void;
  onRetry?: (uploadId: string) => void;
};

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    figureImage: {
      insertFigure: (attrs: { uploadId?: string; attachmentId?: string; alt?: string; width?: number | null }, pos?: number) => ReturnType;
    };
  }
}

/**
 * Block image ("figure") stored as an attachment reference — never a data URL — with width,
 * alignment, caption and alt text. Text before and after stays fully editable.
 */
export const FigureImage = Node.create<FigureImageOptions>({
  name: "image",
  group: "block",
  atom: true,
  draggable: true,
  selectable: true,

  addOptions() {
    return { resolveSrc: (id: string) => `/api/files/${id}` };
  },

  addAttributes() {
    return {
      attachmentId: { default: null },
      uploadId: { default: null, rendered: false },
      width: { default: null },
      align: { default: "center" },
      alt: { default: "" },
      caption: { default: "" },
    };
  },

  parseHTML() {
    return [
      {
        tag: "figure.folio-figure",
        getAttrs: (el) => {
          const img = (el as HTMLElement).querySelector("img");
          const id = img?.getAttribute("data-attachment-id");
          if (!id) return false;
          return {
            attachmentId: id,
            width: img?.getAttribute("width") ? Number(img.getAttribute("width")) : null,
            align: (el as HTMLElement).getAttribute("data-align") ?? "center",
            alt: img?.getAttribute("alt") ?? "",
            caption: (el as HTMLElement).querySelector("figcaption")?.textContent ?? "",
          };
        },
      },
    ];
  },

  renderHTML({ node, HTMLAttributes }) {
    const { attachmentId, width, align, alt, caption } = node.attrs;
    const img: [string, Record<string, unknown>] = [
      "img",
      {
        src: attachmentId ? this.options.resolveSrc(attachmentId) : "",
        alt,
        "data-attachment-id": attachmentId,
        ...(width ? { width: String(width), style: `width:${width}px` } : {}),
      },
    ];
    return [
      "figure",
      mergeAttributes(HTMLAttributes, { class: "folio-figure", "data-align": align }),
      img,
      ...(caption ? [["figcaption", {}, caption]] : []),
    ] as never;
  },

  addCommands() {
    return {
      insertFigure:
        (attrs, pos) =>
        ({ chain }) => {
          const node = { type: this.name, attrs: { align: "center", ...attrs } };
          return (pos === undefined ? chain().insertContent(node) : chain().insertContentAt(pos, node))
            .command(({ tr }) => {
              // Move the caret into the block after the new image so typing continues below it,
              // adding a paragraph only when nothing follows (no stray empty lines otherwise).
              let figPos: number | null = null;
              tr.doc.descendants((n, p) => {
                if (figPos !== null) return false;
                if (n.type.name === this.name && ((attrs.uploadId && n.attrs.uploadId === attrs.uploadId) || (!attrs.uploadId && attrs.attachmentId && n.attrs.attachmentId === attrs.attachmentId))) figPos = p;
                return true;
              });
              if (figPos === null) return true;
              const fig = tr.doc.nodeAt(figPos)!;
              const afterPos = figPos + fig.nodeSize;
              const next = tr.doc.nodeAt(afterPos);
              if (!next || !next.isTextblock) tr.insert(afterPos, tr.doc.type.schema.nodes.paragraph.create());
              tr.setSelection(TextSelection.create(tr.doc, afterPos + 1));
              return true;
            })
            .run();
        },
    };
  },

  addNodeView() {
    return ReactNodeViewRenderer(FigureView);
  },
});

function FigureView({ node, updateAttributes, deleteNode, selected, editor, extension, getPos }: ReactNodeViewProps) {
  const opts = extension.options as FigureImageOptions;
  const { attachmentId, uploadId, width, align, alt, caption } = node.attrs as {
    attachmentId: string | null;
    uploadId: string | null;
    width: number | null;
    align: FigureAlign;
    alt: string;
    caption: string;
  };
  React.useSyncExternalStore(uploadStore.subscribe, uploadStore.snapshot, () => 0);
  const upload = uploadStore.get(uploadId);
  const editable = editor.isEditable;
  const imgRef = React.useRef<HTMLImageElement>(null);
  const [broken, setBroken] = React.useState(false);
  const [editingAlt, setEditingAlt] = React.useState(false);

  const src = upload?.previewUrl ?? (attachmentId ? opts.resolveSrc(attachmentId) : "");

  // Drag the corner handle to resize; height follows the image's aspect ratio.
  const startResize = (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const img = imgRef.current;
    if (!img) return;
    const startX = e.clientX;
    const startW = img.getBoundingClientRect().width;
    const maxW = (img.closest(".ProseMirror") as HTMLElement | null)?.clientWidth ?? 900;
    const dir = align === "right" ? -1 : align === "center" ? 2 : 1;
    const move = (ev: PointerEvent) => {
      const w = Math.round(Math.min(maxW, Math.max(80, startW + (ev.clientX - startX) * dir)));
      img.style.width = `${w}px`;
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      updateAttributes({ width: Math.round(img.getBoundingClientRect().width) });
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const btn = "flex size-7 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground [&_svg]:size-[15px]";

  return (
    <NodeViewWrapper
      as="figure"
      className="folio-figure group/fig relative"
      data-align={align}
      data-testid="doc-figure"
      data-attachment-id={attachmentId ?? undefined}
    >
      <div className={cn("relative inline-block max-w-full", selected && editable && "rounded-[7px] ring-2 ring-accent ring-offset-2 ring-offset-background")} data-drag-handle>
        {broken && !upload ? (
          <div className="flex h-40 w-80 max-w-full flex-col items-center justify-center gap-2 rounded-md border border-dashed border-border-strong bg-surface-2 text-[12px] text-muted-foreground">
            <ImageOff className="size-5" /> Image unavailable
          </div>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            ref={imgRef}
            src={src}
            alt={alt}
            draggable={false}
            onError={() => setBroken(true)}
            style={width ? { width } : undefined}
            className={cn(upload && !upload.error && "opacity-70")}
          />
        )}

        {upload && !upload.error ? (
          <div className="absolute inset-x-3 bottom-3 h-1.5 overflow-hidden rounded-full bg-black/25">
            <div className="h-full bg-white transition-[width]" style={{ width: `${Math.max(5, upload.progress * 100)}%` }} />
          </div>
        ) : null}
        {upload?.error ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 rounded-md bg-background/85 text-[12px]">
            <span className="text-danger">Upload failed: {upload.error}</span>
            <div className="flex gap-2">
              <button className="flex items-center gap-1 rounded border border-border bg-surface px-2 py-1 hover:bg-muted" onClick={() => opts.onRetry?.(uploadId!)}>
                <RefreshCw className="size-3" /> Retry
              </button>
              <button className="rounded border border-border bg-surface px-2 py-1 hover:bg-muted" onClick={() => deleteNode()}>
                Remove
              </button>
            </div>
          </div>
        ) : null}

        {editable && !upload ? (
          <>
            <div
              className={cn(
                "absolute -top-10 left-1/2 z-10 flex -translate-x-1/2 items-center gap-0.5 rounded-md border border-border bg-surface p-0.5 shadow-pop",
                selected ? "flex" : "hidden",
              )}
              contentEditable={false}
              data-testid="figure-toolbar"
            >
              {(["left", "center", "right"] as const).map((a) => {
                const I = a === "left" ? AlignLeft : a === "center" ? AlignCenter : AlignRight;
                return (
                  <button key={a} className={cn(btn, align === a && "bg-muted text-foreground")} onClick={() => updateAttributes({ align: a })} title={`Align ${a}`} aria-label={`Align ${a}`}>
                    <I />
                  </button>
                );
              })}
              <span className="mx-0.5 h-4 w-px bg-border" />
              <button className={cn(btn, alt && "text-foreground")} onClick={() => setEditingAlt((v) => !v)} title="Alt text" aria-label="Alt text">
                <Type />
              </button>
              <button className={btn} onClick={() => updateAttributes({ width: null })} title="Reset size" aria-label="Reset size">
                <span className="text-[10px] font-semibold">1:1</span>
              </button>
              <button className={btn} onClick={() => opts.onReplace?.({ getPos: getPos as () => number | undefined })} title="Replace image" aria-label="Replace image">
                <Replace />
              </button>
              <button className={cn(btn, "hover:text-danger")} onClick={() => deleteNode()} title="Delete image" aria-label="Delete image">
                <Trash2 />
              </button>
            </div>
            <span
              onPointerDown={startResize}
              className={cn(
                "absolute -bottom-1.5 -right-1.5 size-3.5 cursor-nwse-resize rounded-sm border-2 border-background bg-accent",
                selected ? "block" : "hidden group-hover/fig:block",
              )}
              contentEditable={false}
              data-testid="figure-resize"
              aria-label="Resize image"
            />
          </>
        ) : null}
      </div>

      {editable && editingAlt && selected ? (
        <input
          autoFocus
          value={alt}
          onChange={(e) => updateAttributes({ alt: e.target.value })}
          onKeyDown={(e) => e.key === "Enter" && setEditingAlt(false)}
          placeholder="Describe the image for screen readers"
          className="mt-2 h-7 w-72 max-w-full rounded border border-input bg-surface px-2 text-[12px]"
          contentEditable={false}
        />
      ) : null}

      {editable ? (
        <input
          value={caption}
          onChange={(e) => updateAttributes({ caption: e.target.value })}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              const pos = (getPos as () => number | undefined)();
              if (pos !== undefined) editor.chain().focus().setTextSelection(pos + node.nodeSize).run();
            }
          }}
          placeholder="Add a caption"
          data-testid="figure-caption"
          className={cn(
            "mt-1.5 w-full max-w-[min(100%,40rem)] bg-transparent text-[13px]",
            align === "left" ? "text-left" : align === "right" ? "text-right" : "text-center",
            " text-muted-foreground outline-none placeholder:text-muted-foreground/40",
            !caption && !selected && "opacity-0 focus:opacity-100 group-hover/fig:opacity-100",
          )}
          contentEditable={false}
        />
      ) : caption ? (
        <figcaption style={{ textAlign: align }}>{caption}</figcaption>
      ) : null}
    </NodeViewWrapper>
  );
}
