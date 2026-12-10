import { z } from "zod";

/** Max serialized JSON size for one item's content. Images are references, so this is generous. */
export const MAX_CONTENT_BYTES = 8 * 1024 * 1024;

export type ItemKindName = "CANVAS" | "DOCUMENT";

export type CanvasFileRef = { attachmentId: string; mimeType: string };

export type CanvasContent = {
  type: "folio/canvas";
  version: 1;
  elements: Record<string, unknown>[];
  appState: Record<string, unknown>;
  /** Excalidraw fileId → stored attachment. Binary data is never embedded. */
  files: Record<string, CanvasFileRef>;
};

export type DocNode = {
  type: string;
  attrs?: Record<string, unknown>;
  content?: DocNode[];
  text?: string;
  marks?: { type: string; attrs?: Record<string, unknown> }[];
};

export type DocumentContent = DocNode & { type: "doc" };

export const emptyCanvas = (): CanvasContent => ({
  type: "folio/canvas",
  version: 1,
  elements: [],
  appState: { viewBackgroundColor: "#ffffff" },
  files: {},
});

export const emptyDocument = (): DocumentContent => ({ type: "doc", content: [{ type: "paragraph" }] });

export const canvasContentSchema = z.object({
  type: z.literal("folio/canvas"),
  version: z.literal(1),
  elements: z.array(z.record(z.string(), z.unknown())).max(50_000),
  appState: z.record(z.string(), z.unknown()),
  files: z.record(
    z.string().max(200),
    z.object({ attachmentId: z.string().min(1).max(64), mimeType: z.string().max(100) }),
  ),
});

const docNode: z.ZodType<DocNode> = z.lazy(() =>
  z.object({
    type: z.string().max(64),
    attrs: z.record(z.string(), z.unknown()).optional(),
    content: z.array(docNode).optional(),
    text: z.string().optional(),
    marks: z
      .array(z.object({ type: z.string().max(64), attrs: z.record(z.string(), z.unknown()).optional() }))
      .optional(),
  }),
);

export const documentContentSchema = z.object({ type: z.literal("doc"), content: z.array(docNode).optional() });

export function parseContent(kind: ItemKindName, content: unknown) {
  return kind === "CANVAS" ? canvasContentSchema.parse(content) : documentContentSchema.parse(content);
}

function walkDoc(node: DocNode | undefined, visit: (n: DocNode) => void) {
  if (!node) return;
  visit(node);
  node.content?.forEach((c) => walkDoc(c, visit));
}

/** All attachment ids an item's content references. */
export function extractAttachmentIds(kind: ItemKindName, content: unknown): string[] {
  const ids = new Set<string>();
  if (!content || typeof content !== "object") return [];
  if (kind === "CANVAS") {
    const c = content as Partial<CanvasContent>;
    const used = new Set(
      (c.elements ?? [])
        .filter((e) => e.type === "image" && !e.isDeleted && typeof e.fileId === "string")
        .map((e) => e.fileId as string),
    );
    for (const [fileId, ref] of Object.entries(c.files ?? {})) {
      if (used.has(fileId) && ref?.attachmentId) ids.add(ref.attachmentId);
    }
  } else {
    walkDoc(content as DocNode, (n) => {
      if (n.type === "image" && typeof n.attrs?.attachmentId === "string") ids.add(n.attrs.attachmentId);
    });
  }
  return [...ids];
}

/** Plain-text preview used on dashboard cards and in search. */
export function extractExcerpt(kind: ItemKindName, content: unknown, max = 280): string {
  if (!content || typeof content !== "object") return "";
  const parts: string[] = [];
  if (kind === "CANVAS") {
    for (const e of (content as Partial<CanvasContent>).elements ?? []) {
      if (e.type === "text" && !e.isDeleted && typeof e.text === "string") parts.push(e.text);
    }
  } else {
    const blocks: string[] = [];
    const visitBlock = (n: DocNode) => {
      if (n.type === "text") return;
      if (n.content?.every((c) => c.type === "text")) {
        blocks.push(n.content.map((c) => c.text ?? "").join(""));
        return;
      }
      n.content?.forEach(visitBlock);
    };
    visitBlock(content as DocNode);
    parts.push(...blocks);
  }
  const text = parts.join(" · ").replace(/\s+/g, " ").trim();
  return text.length > max ? text.slice(0, max - 1) + "…" : text;
}

/** Strip unsaved-upload placeholders and anything transient before persisting a document. */
export function sanitizeDocument(doc: DocumentContent): DocumentContent {
  const clean = (n: DocNode): DocNode | null => {
    if (n.type === "image" && !n.attrs?.attachmentId) return null;
    if (!n.content) return n;
    return { ...n, content: n.content.map(clean).filter((c): c is DocNode => c !== null) };
  };
  return (clean(doc) as DocumentContent) ?? emptyDocument();
}
