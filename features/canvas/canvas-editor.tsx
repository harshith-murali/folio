"use client";
import * as React from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import {
  ArrowLeftRight, ArrowRight, Boxes, Circle, Copy, Diamond, Download, Eraser, Expand, FileJson, FileUp, Grid3x3, Hand, History, ImageIcon, ImagePlus,
  Magnet, Maximize, Minus, MoreHorizontal, MousePointer2, Pencil, PenTool, Shapes, Share2, Square, Star, StickyNote,
  Shrink, Trash2, Type, Workflow,
} from "lucide-react";
import "@excalidraw/excalidraw/index.css";
import type { ExcalidrawImperativeAPI, AppState, BinaryFiles, BinaryFileData } from "@excalidraw/excalidraw/types";
import type { CanvasContent, CanvasFileRef } from "@/lib/content";
import { api, prepareImageForUpload, rasterizeSvg, uploadImage } from "@/lib/api";
import { ACCEPTED_IMAGE_TYPES, MAX_UPLOAD_BYTES } from "@/lib/images";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Tip } from "@/components/ui/tooltip";
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger, MenuCheckboxItem } from "@/components/ui/menu";
import { Spinner } from "@/components/ui/spinner";
import { ShareDialog } from "@/features/sharing/share-dialog";
import {
  BackLink, RecoveryBanner, SaveIndicator, TitleInput, UploadTray, VersionHistoryDialog,
} from "@/features/editor/editor-chrome";
import { NOT_READY, clearBackup, readBackup, useAutosave, type LocalBackup } from "@/features/editor/use-autosave";
import { DiagramDialog } from "@/features/canvas/diagram-dialog";
import { SHAPE_DRAG_TYPE, ShapeLibraryPanel } from "@/features/canvas/shape-library-panel";
import { SHAPE_LIBRARY, finalizeShape } from "@/features/canvas/shape-library";
import { CanvasScrollbars } from "@/features/canvas/canvas-scrollbars";
import { PropertiesToggle, usePropertiesHidden } from "@/features/canvas/properties-toggle";
import { useFullscreen } from "@/features/canvas/use-fullscreen";
import { SelectionActions } from "@/features/canvas/selection-actions";

if (typeof window !== "undefined") {
  // Fonts are self-hosted under /public/excalidraw-assets (copied on install).
  (window as unknown as { EXCALIDRAW_ASSET_PATH: string }).EXCALIDRAW_ASSET_PATH = "/excalidraw-assets/";
}

const Excalidraw = dynamic(async () => (await import("@excalidraw/excalidraw")).Excalidraw, {
  ssr: false,
  loading: () => (
    <div className="flex size-full items-center justify-center text-muted-foreground">
      <Spinner />
    </div>
  ),
});

type Lib = typeof import("@excalidraw/excalidraw");
let libPromise: Promise<Lib> | null = null;
const lib = () => (libPromise ??= import("@excalidraw/excalidraw"));

type El = { id: string; type: string; version: number; isDeleted?: boolean; fileId?: string | null; x: number; y: number; width: number; height: number; [k: string]: unknown };

function EllipseIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={className} aria-hidden>
      <ellipse cx="12" cy="12" rx="10" ry="6.5" />
    </svg>
  );
}

function RoundedRectIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={className} aria-hidden>
      <rect x="2.5" y="5" width="19" height="14" rx="5" />
    </svg>
  );
}

type ToolId =
  | "selection" | "hand" | "freedraw" | "rectangle" | "rounded" | "ellipse" | "circle" | "diamond" | "line" | "arrow" | "biarrow"
  | "connector" | "text" | "sticky" | "image" | "eraser";

const TOOLS: { id: ToolId; label: string; key?: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: "selection", label: "Select", key: "V", icon: MousePointer2 },
  { id: "hand", label: "Hand (pan)", key: "H", icon: Hand },
  { id: "freedraw", label: "Draw", key: "P", icon: Pencil },
  { id: "rectangle", label: "Rectangle", key: "R", icon: Square },
  { id: "rounded", label: "Rounded rectangle", icon: RoundedRectIcon },
  { id: "ellipse", label: "Ellipse", key: "O", icon: EllipseIcon },
  { id: "circle", label: "Circle", icon: Circle },
  { id: "diamond", label: "Diamond", key: "D", icon: Diamond },
  { id: "line", label: "Line", key: "L", icon: Minus },
  { id: "arrow", label: "Arrow", key: "A", icon: ArrowRight },
  { id: "biarrow", label: "Two-way arrow", icon: ArrowLeftRight },
  { id: "connector", label: "Connector (elbow)", icon: Workflow },
  { id: "text", label: "Text", key: "T", icon: Type },
  { id: "sticky", label: "Sticky note", icon: StickyNote },
  { id: "image", label: "Insert images", icon: ImagePlus },
  { id: "eraser", label: "Eraser", key: "E", icon: Eraser },
];

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

const safeName = (s: string) => s.replace(/[^\p{L}\p{N} ._-]+/gu, "").trim() || "canvas";

function blobToDataURL(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

function imageSize(dataURL: string) {
  return new Promise<{ w: number; h: number }>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
    img.onerror = reject;
    img.src = dataURL;
  });
}

function sceneVersion(elements: readonly El[]) {
  let v = elements.length;
  for (const e of elements) v += e.version;
  return v;
}

const PERSISTED_APPSTATE = ["viewBackgroundColor", "gridSize", "gridStep", "gridModeEnabled", "objectsSnapModeEnabled", "scrollX", "scrollY", "zoom"] as const;

const THUMBNAIL_INTERVAL_MS = 5 * 60 * 1000;

export type CanvasItem = { id: string; title: string; content: CanvasContent; version: number; lastEditedAt: string; favorite: boolean };

export function CanvasEditor({ item }: { item: CanvasItem }) {
  const router = useRouter();
  const { resolvedTheme } = useTheme();
  const [excalidraw, setExcalidraw] = React.useState<ExcalidrawImperativeAPI | null>(null);
  const apiRef = React.useRef<ExcalidrawImperativeAPI | null>(null);
  const [title, setTitle] = React.useState(item.title);
  const titleRef = React.useRef(item.title);
  const [tool, setTool] = React.useState<ToolId>("selection");
  const toolRef = React.useRef<ToolId>("selection");
  const [zoom, setZoom] = React.useState(1);
  const [grid, setGrid] = React.useState(!!item.content.appState?.gridModeEnabled);
  const [snap, setSnap] = React.useState(!!item.content.appState?.objectsSnapModeEnabled);
  // Apple Pencil / stylus: in pen mode the pen draws and fingers only pan and zoom.
  const [pen, setPen] = React.useState({ mode: false, detected: false });
  const [favorite, setFavorite] = React.useState(item.favorite);
  const [uploads, setUploads] = React.useState<{ id: string; name: string; progress: number; error?: string }[]>([]);
  const [shareOpen, setShareOpen] = React.useState(false);
  const [historyOpen, setHistoryOpen] = React.useState(false);
  const [diagramOpen, setDiagramOpen] = React.useState(false);
  const [libraryOpen, setLibraryOpen] = React.useState(false);
  const [propsHidden, setPropsHidden] = usePropertiesHidden();
  const [hostEl, setHostEl] = React.useState<HTMLDivElement | null>(null);
  const fullscreen = useFullscreen();
  const lastInsert = React.useRef<{ base: { x: number; y: number }; n: number } | null>(null);
  const [loadingFiles, setLoadingFiles] = React.useState(Object.keys(item.content.files ?? {}).length > 0);
  const [recovery, setRecovery] = React.useState<LocalBackup | null>(null);

  const uploaded = React.useRef(new Map<string, CanvasFileRef>(Object.entries(item.content.files ?? {})));
  const pending = React.useRef(new Set<string>());
  const failed = React.useRef(new Set<string>());
  const lastVersion = React.useRef<number | null>(null);
  const lastPersistKey = React.useRef<string>("");
  const circleMode = React.useRef(false);
  const knownCount = React.useRef(0);
  const knownIds = React.useRef(new Set<string>());
  const lastThumb = React.useRef(0);
  const thumbDirty = React.useRef(false);
  // Latest scene seen in onChange; Excalidraw clears its own scene before our unmount cleanup runs.
  const lastScene = React.useRef<{ elements: readonly unknown[]; appState: AppState; files: BinaryFiles } | null>(null);
  const imageInput = React.useRef<HTMLInputElement>(null);
  const importInput = React.useRef<HTMLInputElement>(null);

  const getContent = React.useCallback((): CanvasContent | typeof NOT_READY => {
    const a = apiRef.current;
    if (!a) return NOT_READY;
    if (pending.current.size > 0) return NOT_READY;
    const elements = a.getSceneElements() as unknown as El[];
    const st = a.getAppState() as unknown as Record<string, unknown>;
    const appState: Record<string, unknown> = {};
    for (const k of PERSISTED_APPSTATE) if (st[k] !== undefined) appState[k] = st[k];
    const files: Record<string, CanvasFileRef> = {};
    for (const e of elements) {
      if (e.type === "image" && e.fileId) {
        const ref = uploaded.current.get(e.fileId);
        if (ref) files[e.fileId] = ref;
      }
    }
    return { type: "folio/canvas", version: 1, elements: elements as unknown as Record<string, unknown>[], appState, files };
  }, []);

  // Each thumbnail is an object-storage write. Free storage tiers allow only a few thousand writes a
  // month, so refresh at most every 5 minutes while editing, plus once when the editor closes.
  const makeThumbnail = React.useCallback(async (force = false) => {
    const scene = lastScene.current;
    if (!scene || !thumbDirty.current) return;
    if (!force && lastThumb.current && Date.now() - lastThumb.current < THUMBNAIL_INTERVAL_MS) return;
    lastThumb.current = Date.now();
    thumbDirty.current = false;
    const { appState, files } = scene;
    const elements = (scene.elements as readonly El[]).filter((e) => !e.isDeleted);
    if (!elements.length) return;
    try {
      const { exportToBlob } = await lib();
      const blob = await exportToBlob({
        elements,
        files,
        appState: { ...appState, exportBackground: true, exportWithDarkMode: false, viewBackgroundColor: "#ffffff" },
        mimeType: "image/png",
        maxWidthOrHeight: 640,
        exportPadding: 16,
      });
      const fd = new FormData();
      fd.append("file", blob, "thumb.png");
      await fetch(`/api/items/${item.id}/thumbnail`, { method: "POST", body: fd });
    } catch (e) {
      console.warn("thumbnail failed", e);
    }
  }, [item.id]);

  const autosave = useAutosave({
    itemId: item.id,
    initialVersion: item.version,
    initialSavedAt: item.lastEditedAt,
    getContent,
    getTitle: () => titleRef.current,
    debounceMs: 1200,
    maxWaitMs: 6000,
    onSaved: () => void makeThumbnail(),
  });
  const { markDirty } = autosave;

  React.useEffect(() => () => void makeThumbnail(true), [makeThumbnail]);

  // ───────────── Image uploads ─────────────
  const startUpload = React.useCallback(
    async (fileId: string, file: BinaryFileData) => {
      pending.current.add(fileId);
      failed.current.delete(fileId);
      setUploads((u) => [...u.filter((x) => x.id !== fileId), { id: fileId, name: file.mimeType.replace("image/", "").toUpperCase() + " image", progress: 0 }]);
      try {
        let raw = await (await fetch(file.dataURL)).blob();
        if (raw.type === "image/svg+xml" || file.mimeType === "image/svg+xml") raw = await rasterizeSvg(raw);
        const blob = await prepareImageForUpload(raw, MAX_UPLOAD_BYTES);
        const res = await uploadImage(blob, item.id, (p) =>
          setUploads((u) => u.map((x) => (x.id === fileId ? { ...x, progress: p } : x))),
        );
        uploaded.current.set(fileId, { attachmentId: res.id, mimeType: res.mimeType });
        pending.current.delete(fileId);
        setUploads((u) => u.filter((x) => x.id !== fileId));
        thumbDirty.current = true;
        markDirty();
      } catch (e) {
        pending.current.delete(fileId);
        failed.current.add(fileId);
        const msg = (e as Error).message || "Upload failed";
        setUploads((u) => u.map((x) => (x.id === fileId ? { ...x, error: msg } : x)));
        toast.error("Image upload failed", { description: msg });
      }
    },
    [item.id, markDirty],
  );

  const retryUpload = React.useCallback(
    (fileId: string) => {
      const f = apiRef.current?.getFiles()[fileId];
      if (f) void startUpload(fileId, f);
      else setUploads((u) => u.filter((x) => x.id !== fileId));
    },
    [startUpload],
  );

  // ───────────── Loading stored images ─────────────
  const loadStoredFiles = React.useCallback(async (a: ExcalidrawImperativeAPI, refs: Record<string, CanvasFileRef>) => {
    const entries = Object.entries(refs);
    let i = 0;
    let failures = 0;
    const worker = async () => {
      while (i < entries.length) {
        const [fileId, ref] = entries[i++];
        try {
          const res = await fetch(`/api/files/${ref.attachmentId}`);
          if (!res.ok) throw new Error(String(res.status));
          const dataURL = await blobToDataURL(await res.blob());
          a.addFiles([{ id: fileId as BinaryFileData["id"], dataURL: dataURL as BinaryFileData["dataURL"], mimeType: ref.mimeType as BinaryFileData["mimeType"], created: Date.now() }]);
        } catch {
          failures++;
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(4, entries.length) }, worker));
    setLoadingFiles(false);
    if (failures) toast.error(`${failures} image${failures > 1 ? "s" : ""} couldn't be loaded`);
  }, []);

  const onApi = React.useCallback(
    (a: ExcalidrawImperativeAPI) => {
      apiRef.current = a;
      setExcalidraw(a);
      void loadStoredFiles(a, item.content.files ?? {});
      const backup = readBackup(item.id);
      if (backup && backup.baseVersion === item.version && backup.at > new Date(item.lastEditedAt).getTime()) setRecovery(backup);
      else if (backup) clearBackup(item.id);
    },
    [item, loadStoredFiles],
  );

  // ───────────── Change tracking ─────────────
  const onChange = React.useCallback(
    (elements: readonly unknown[], appState: AppState, files: BinaryFiles) => {
      const els = elements as readonly El[];
      lastScene.current = { elements, appState, files };
      const at = appState.activeTool.type;
      setZoom((z) => (z === appState.zoom.value ? z : appState.zoom.value));
      setPen((p) => (p.mode === appState.penMode && p.detected === appState.penDetected ? p : { mode: appState.penMode, detected: appState.penDetected }));

      // Circle tool: make freshly drawn ellipses perfectly round. Checked before the tool
      // state is updated, because Excalidraw switches back to "selection" on the same change.
      if (els.length !== knownCount.current && !appState.newElement) {
        if (circleMode.current) {
          const fresh = els.filter((e) => e.type === "ellipse" && !e.isDeleted && !knownIds.current.has(e.id) && Math.abs(e.width - e.height) > 0.5);
          if (fresh.length) {
            const ids = new Set(fresh.map((f) => f.id));
            setTimeout(() => {
              const a = apiRef.current;
              if (!a) return;
              a.updateScene({
                elements: (a.getSceneElementsIncludingDeleted() as unknown as El[]).map((e) => {
                  if (!ids.has(e.id)) return e;
                  const d = Math.max(e.width, e.height);
                  return { ...e, width: d, height: d, version: e.version + 1, versionNonce: Math.floor(Math.random() * 2 ** 31) };
                }) as never,
              });
            }, 0);
          }
        }
        knownCount.current = els.length;
        knownIds.current = new Set(els.map((e) => e.id));
      }

      // Map Excalidraw's active tool back onto our rail (several rail tools share one native tool).
      const prev = toolRef.current;
      const mapped: ToolId =
        prev === "rounded" && at === "rectangle" ? "rounded"
        : prev === "circle" && at === "ellipse" ? "circle"
        : (prev === "biarrow" || prev === "connector") && at === "arrow" ? prev
        : TOOLS.some((x) => x.id === at) ? (at as ToolId) : prev;
      if (!appState.newElement && mapped !== "circle") circleMode.current = false;
      if (mapped !== prev) {
        toolRef.current = mapped;
        setTool(mapped);
      }

      // Upload newly pasted / dropped / inserted images.
      for (const e of els) {
        if (e.type !== "image" || e.isDeleted || !e.fileId) continue;
        const id = e.fileId;
        if (uploaded.current.has(id) || pending.current.has(id) || failed.current.has(id)) continue;
        const f = files[id];
        if (f?.dataURL) void startUpload(id, f);
      }

      const v = sceneVersion(els);
      const persistKey = `${appState.viewBackgroundColor}|${appState.gridModeEnabled}|${appState.objectsSnapModeEnabled}`;
      if (lastVersion.current === null) {
        lastVersion.current = v;
        lastPersistKey.current = persistKey;
        return;
      }
      if (v !== lastVersion.current || persistKey !== lastPersistKey.current) {
        lastVersion.current = v;
        lastPersistKey.current = persistKey;
        thumbDirty.current = true;
        markDirty();
      }
    },
    [markDirty, startUpload],
  );

  // ───────────── Tools ─────────────
  const viewportCenter = () => {
    const st = apiRef.current!.getAppState();
    return { x: st.width / 2 / st.zoom.value - st.scrollX, y: st.height / 2 / st.zoom.value - st.scrollY };
  };

  const appendElements = React.useCallback(async (skeleton: Record<string, unknown>[], center?: { x: number; y: number }, post?: (els: El[]) => El[]) => {
    const a = apiRef.current;
    if (!a) return [];
    const { convertToExcalidrawElements, CaptureUpdateAction } = await lib();
    let els = convertToExcalidrawElements(skeleton as never, { regenerateIds: true }) as unknown as El[];
    if (post) els = post(els);
    if (center) {
      const minX = Math.min(...els.map((e) => e.x));
      const minY = Math.min(...els.map((e) => e.y));
      const maxX = Math.max(...els.map((e) => e.x + e.width));
      const maxY = Math.max(...els.map((e) => e.y + e.height));
      const dx = center.x - (minX + maxX) / 2;
      const dy = center.y - (minY + maxY) / 2;
      els = els.map((e) => ({ ...e, x: e.x + dx, y: e.y + dy }));
    }
    a.updateScene({
      elements: [...a.getSceneElementsIncludingDeleted(), ...(els as never[])],
      appState: { selectedElementIds: Object.fromEntries(els.filter((e) => !e.containerId).map((e) => [e.id, true])) as never },
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
    return els;
  }, []);

  const insertImages = React.useCallback(
    async (fileList: File[], at?: { x: number; y: number }) => {
      const a = apiRef.current;
      if (!a) return;
      const images = fileList.filter((f) => (ACCEPTED_IMAGE_TYPES as readonly string[]).includes(f.type));
      if (images.length < fileList.length) toast.error("Some files were skipped", { description: "Only PNG, JPEG, WebP and GIF images are supported." });
      if (!images.length) return;
      const skeleton: Record<string, unknown>[] = [];
      let x = 0;
      for (const file of images) {
        const blob = await prepareImageForUpload(file, MAX_UPLOAD_BYTES);
        const dataURL = await blobToDataURL(blob);
        const { w, h } = await imageSize(dataURL);
        const scale = Math.min(1, 640 / w, 480 / h);
        const fileId = crypto.randomUUID().replace(/-/g, "");
        a.addFiles([{ id: fileId as BinaryFileData["id"], dataURL: dataURL as BinaryFileData["dataURL"], mimeType: blob.type as BinaryFileData["mimeType"], created: Date.now() }]);
        skeleton.push({ type: "image", fileId, x, y: 0, width: w * scale, height: h * scale });
        x += w * scale + 32;
      }
      await appendElements(skeleton, at ?? viewportCenter());
      a.setActiveTool({ type: "selection" });
    },
    [appendElements],
  );

  /** Inserts a library symbol (UML / architecture / device) as one editable group. */
  const insertShape = React.useCallback(
    async (shapeId: string, at?: { x: number; y: number }) => {
      const shape = SHAPE_LIBRARY.find((s) => s.id === shapeId);
      const a = apiRef.current;
      if (!shape || !a) return;
      const groupId = `g${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
      let target = at;
      if (!target) {
        // Repeated clicks cascade instead of stacking exactly on top of each other.
        const c = viewportCenter();
        const last = lastInsert.current;
        const step = last && Math.hypot(last.base.x - c.x, last.base.y - c.y) < 1 ? last.n + 1 : 0;
        lastInsert.current = { base: c, n: step };
        target = { x: c.x + (step % 8) * 36, y: c.y + (step % 8) * 36 };
      }
      await appendElements(shape.build(), target, (els) => finalizeShape(els, groupId) as El[]);
      a.updateScene({ appState: { selectedGroupIds: { [groupId]: true } } as never });
      a.setActiveTool({ type: "selection" });
    },
    [appendElements],
  );

  const selectTool = React.useCallback(
    async (id: ToolId) => {
      const a = apiRef.current;
      if (!a) return;
      circleMode.current = id === "circle";
      if (id === "image") {
        imageInput.current?.click();
        return;
      }
      if (id === "sticky") {
        const c = viewportCenter();
        await appendElements(
          [
            {
              type: "rectangle",
              x: 0,
              y: 0,
              width: 200,
              height: 160,
              backgroundColor: "#ffec99",
              strokeColor: "#e8b500",
              fillStyle: "solid",
              strokeWidth: 1,
              roughness: 0,
              roundness: { type: 3 },
              label: { text: "Note", fontSize: 20, textAlign: "left", verticalAlign: "top", strokeColor: "#1e1e1e" },
            },
          ],
          { x: c.x + (Math.random() - 0.5) * 60, y: c.y + (Math.random() - 0.5) * 60 },
        );
        toolRef.current = "selection";
        setTool("selection");
        return;
      }
      const appState: Record<string, unknown> = {};
      let type = id as string;
      if (id === "rectangle") appState.currentItemRoundness = "sharp";
      if (id === "rounded") {
        type = "rectangle";
        appState.currentItemRoundness = "round";
      }
      if (id === "circle") type = "ellipse";
      if (id === "arrow") Object.assign(appState, { currentItemStartArrowhead: null, currentItemEndArrowhead: "arrow", currentItemArrowType: "round" });
      if (id === "biarrow") {
        type = "arrow";
        Object.assign(appState, { currentItemStartArrowhead: "arrow", currentItemEndArrowhead: "arrow", currentItemArrowType: "round" });
      }
      if (id === "connector") {
        type = "arrow";
        Object.assign(appState, { currentItemStartArrowhead: null, currentItemEndArrowhead: "arrow", currentItemArrowType: "elbow" });
      }
      toolRef.current = id;
      setTool(id);
      if (Object.keys(appState).length) a.updateScene({ appState: appState as never });
      a.setActiveTool({ type: type as never });
    },
    [appendElements],
  );

  // Multi-image drops (Excalidraw natively handles a single dropped image).
  const onDropCapture = React.useCallback(
    (e: React.DragEvent) => {
      const shapeId = e.dataTransfer.getData(SHAPE_DRAG_TYPE);
      if (shapeId) {
        e.preventDefault();
        e.stopPropagation();
        const a = apiRef.current;
        if (!a) return;
        const st = a.getAppState();
        const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
        void insertShape(shapeId, { x: (e.clientX - rect.left) / st.zoom.value - st.scrollX, y: (e.clientY - rect.top) / st.zoom.value - st.scrollY });
        return;
      }
      const files = Array.from(e.dataTransfer.files ?? []).filter((f) => f.type.startsWith("image/"));
      if (files.length <= 1) return;
      e.preventDefault();
      e.stopPropagation();
      const a = apiRef.current;
      if (!a) return;
      const st = a.getAppState();
      const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
      const at = { x: (e.clientX - rect.left) / st.zoom.value - st.scrollX, y: (e.clientY - rect.top) / st.zoom.value - st.scrollY };
      void insertImages(files, at);
    },
    [insertImages, insertShape],
  );

  // ───────────── Export / import ─────────────
  async function exportAs(kind: "png" | "svg" | "json" | "pdf" | "clipboard") {
    const a = apiRef.current;
    if (!a) return;
    const elements = a.getSceneElements();
    if (!elements.length && kind !== "json") return toast.error("The canvas is empty");
    const L = await lib();
    const appState = { ...a.getAppState(), exportBackground: true, exportWithDarkMode: false };
    const files = a.getFiles();
    const name = safeName(titleRef.current);
    try {
      if (kind === "png" || kind === "pdf") {
        const blob = await L.exportToBlob({ elements, appState, files, mimeType: "image/png", exportPadding: 24, getDimensions: (w: number, h: number) => ({ width: w * 2, height: h * 2, scale: 2 }) });
        if (kind === "png") return download(blob, `${name}.png`);
        const { jsPDF } = await import("jspdf");
        const dataURL = await blobToDataURL(blob);
        const { w, h } = await imageSize(dataURL);
        const pdf = new jsPDF({ orientation: w >= h ? "landscape" : "portrait", unit: "px", format: [w / 2, h / 2], hotfixes: ["px_scaling"] });
        pdf.addImage(dataURL, "PNG", 0, 0, w / 2, h / 2);
        return pdf.save(`${name}.pdf`);
      }
      if (kind === "svg") {
        const svg = await L.exportToSvg({ elements, appState, files, exportPadding: 24 });
        return download(new Blob([svg.outerHTML], { type: "image/svg+xml" }), `${name}.svg`);
      }
      if (kind === "json") {
        const json = L.serializeAsJSON(elements, a.getAppState(), files, "local");
        return download(new Blob([json], { type: "application/json" }), `${name}.excalidraw`);
      }
      await L.exportToClipboard({ elements, appState, files, type: "png" });
      toast.success("Copied as PNG");
    } catch (e) {
      toast.error("Export failed", { description: (e as Error).message });
    }
  }

  async function importJson(file: File) {
    const a = apiRef.current;
    if (!a) return;
    try {
      const L = await lib();
      const scene = await L.loadFromBlob(file, a.getAppState(), a.getSceneElements());
      if (scene.files) a.addFiles(Object.values(scene.files));
      a.updateScene({
        elements: scene.elements,
        appState: { viewBackgroundColor: scene.appState.viewBackgroundColor },
        captureUpdate: L.CaptureUpdateAction.IMMEDIATELY,
      });
      a.scrollToContent(undefined, { fitToContent: true });
      toast.success("Imported", { description: "Use undo (⌘Z) to go back to the previous content." });
    } catch (e) {
      toast.error("That file isn't a valid canvas", { description: (e as Error).message });
    }
  }

  async function toggleFavorite() {
    const next = !favorite;
    setFavorite(next);
    await api(`/api/items/${item.id}`, { method: "PATCH", json: { favorite: next } }).catch(() => setFavorite(!next));
  }

  async function moveToTrash() {
    await autosave.saveNow();
    await api(`/api/items/${item.id}`, { method: "PATCH", json: { trashed: true } });
    toast.success("Moved to trash");
    router.push("/home");
  }

  async function duplicate() {
    await autosave.saveNow();
    const copy = await api<{ id: string }>(`/api/items/${item.id}/duplicate`, { method: "POST" });
    router.push(`/canvas/${copy.id}`);
  }

  function setAppFlag(key: "gridModeEnabled" | "objectsSnapModeEnabled", value: boolean) {
    apiRef.current?.updateScene({ appState: { [key]: value } as never });
    if (key === "gridModeEnabled") setGrid(value);
    else setSnap(value);
  }

  // Keyboard: Shift+1 fit is native; add Ctrl/Cmd+S to force a save.
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void autosave.saveNow();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [autosave]);

  const initialData = React.useMemo(
    () => ({
      elements: item.content.elements as never,
      appState: { ...item.content.appState, collaborators: undefined } as never,
      scrollToContent: !item.content.appState?.scrollX && item.content.elements.length > 0,
    }),
    [item.content],
  );

  return (
    <div className="flex h-dvh touch-pan-x touch-pan-y flex-col bg-background">
      <header className="flex h-12 shrink-0 items-center gap-1 border-b border-border bg-surface px-2 sm:gap-2">
        <BackLink />
        <TitleInput
          value={title}
          onChange={(v) => {
            setTitle(v);
            titleRef.current = v;
            markDirty();
          }}
          placeholder="Untitled canvas"
        />
        <SaveIndicator
          status={autosave.status}
          lastSavedAt={autosave.lastSavedAt}
          error={autosave.error}
          onRetry={() => autosave.saveNow()}
          onOverwrite={() => autosave.overwrite()}
          onReload={() => window.location.reload()}
          uploading={uploads.filter((u) => !u.error).length}
        />
        <div className="ml-auto flex items-center gap-1">
          {fullscreen.supported ? (
            <Tip label={fullscreen.active ? "Exit full screen" : "Full screen"}>
              <Button variant="ghost" size="icon-sm" aria-label={fullscreen.active ? "Exit full screen" : "Full screen"} aria-pressed={fullscreen.active} onClick={fullscreen.toggle} data-testid="fullscreen-toggle">
                {fullscreen.active ? <Shrink /> : <Expand />}
              </Button>
            </Tip>
          ) : null}
          <Tip label="Zoom to fit" shortcut="⇧1">
            <Button variant="ghost" size="icon-sm" aria-label="Zoom to fit" onClick={() => excalidraw?.scrollToContent(undefined, { fitToContent: true, animate: true })}>
              <Maximize />
            </Button>
          </Tip>
          <Tip label="Reset zoom" shortcut="⇧0">
            <button
              className="h-7 min-w-12 rounded-md px-1.5 text-[12px] tabular-nums text-muted-foreground hover:bg-muted hover:text-foreground max-sm:hidden"
              onClick={() => excalidraw?.updateScene({ appState: { zoom: { value: 1 as never } } })}
              data-testid="zoom-level"
            >
              {Math.round(zoom * 100)}%
            </button>
          </Tip>
          <Tip label={favorite ? "Unfavorite" : "Favorite"}>
            <Button variant="ghost" size="icon-sm" onClick={toggleFavorite} aria-label="Favorite" className="max-sm:hidden">
              <Star className={cn(favorite && "fill-warning text-warning")} />
            </Button>
          </Tip>
          <Menu>
            <MenuTrigger asChild>
              <Button variant="ghost" size="sm" data-testid="export-menu" aria-label="Export">
                <Download /> <span className="max-sm:hidden">Export</span>
              </Button>
            </MenuTrigger>
            <MenuContent align="end" className="w-52">
              <MenuItem onSelect={() => exportAs("png")}>
                <ImageIcon /> PNG image
              </MenuItem>
              <MenuItem onSelect={() => exportAs("svg")}>
                <Shapes /> SVG vector
              </MenuItem>
              <MenuItem onSelect={() => exportAs("pdf")}>
                <Download /> PDF
              </MenuItem>
              <MenuItem onSelect={() => exportAs("clipboard")}>
                <Copy /> Copy as PNG
              </MenuItem>
              <MenuSeparator />
              <MenuItem onSelect={() => exportAs("json")}>
                <FileJson /> JSON (.excalidraw)
              </MenuItem>
              <MenuItem onSelect={() => importInput.current?.click()}>
                <FileUp /> Import JSON…
              </MenuItem>
            </MenuContent>
          </Menu>
          <Button variant="primary" size="sm" onClick={() => setShareOpen(true)} data-testid="share-button">
            <Share2 /> <span className="max-sm:hidden">Share</span>
          </Button>
          <Menu>
            <MenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label="More actions">
                <MoreHorizontal />
              </Button>
            </MenuTrigger>
            <MenuContent align="end" className="w-56">
              <MenuItem onSelect={() => setLibraryOpen(true)}>
                <Boxes /> Shape library…
              </MenuItem>
              <MenuItem onSelect={() => setDiagramOpen(true)}>
                <Shapes /> Insert diagram…
              </MenuItem>
              <MenuItem onSelect={() => setHistoryOpen(true)}>
                <History /> Version history
              </MenuItem>
              <MenuItem onSelect={duplicate}>
                <Copy /> Duplicate canvas
              </MenuItem>
              <MenuSeparator />
              <MenuCheckboxItem checked={grid} onCheckedChange={(v) => setAppFlag("gridModeEnabled", !!v)}>
                Show grid & snap to grid
              </MenuCheckboxItem>
              <MenuCheckboxItem checked={snap} onCheckedChange={(v) => setAppFlag("objectsSnapModeEnabled", !!v)}>
                Snap to objects
              </MenuCheckboxItem>
              <MenuSeparator />
              <MenuItem danger onSelect={moveToTrash}>
                <Trash2 /> Move to trash
              </MenuItem>
            </MenuContent>
          </Menu>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <nav className="flex w-12 shrink-0 flex-col items-center gap-0.5 overflow-y-auto border-r border-border bg-surface py-2" aria-label="Drawing tools" data-testid="tool-rail">
          {TOOLS.map((t, i) => (
            <React.Fragment key={t.id}>
              {i === 2 ? (
                <>
                  <Tip label="Pen mode — Apple Pencil draws, fingers pan & zoom" side="right">
                    <button
                      aria-label="Pen mode"
                      aria-pressed={pen.mode}
                      data-testid="pen-mode"
                      onClick={() => excalidraw?.updateScene({ appState: { penMode: !pen.mode } })}
                      className={cn(
                        "size-9 pointer-coarse:size-10 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground",
                        pen.detected ? "flex" : "hidden pointer-coarse:flex",
                        pen.mode && "bg-accent-soft text-accent hover:bg-accent-soft hover:text-accent",
                      )}
                    >
                      <PenTool className="size-[18px]" />
                    </button>
                  </Tip>
                </>
              ) : null}
              {i === 2 || i === 12 || i === 14 ? <div className="my-1 h-px w-6 bg-border" /> : null}
              <Tip label={t.label} shortcut={t.key} side="right">
                <button
                  aria-label={t.label}
                  aria-pressed={tool === t.id}
                  data-tool={t.id}
                  onClick={() => selectTool(t.id)}
                  className={cn(
                    "flex size-9 pointer-coarse:size-10 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
                    tool === t.id && "bg-accent-soft text-accent hover:bg-accent-soft hover:text-accent",
                  )}
                >
                  <t.icon className="size-[18px]" />
                </button>
              </Tip>
            </React.Fragment>
          ))}
          <div className="my-1 h-px w-6 bg-border" />
          <Tip label="Shape library (UML, architecture, devices)" side="right">
            <button
              aria-label="Shape library"
              aria-pressed={libraryOpen}
              data-testid="open-shape-library"
              onClick={() => setLibraryOpen((v) => !v)}
              className={cn("flex size-9 pointer-coarse:size-10 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground", libraryOpen && "bg-accent-soft text-accent")}
            >
              <Boxes className="size-[18px]" />
            </button>
          </Tip>
          <Tip label="Diagram templates & Mermaid" side="right">
            <button aria-label="Insert diagram" onClick={() => setDiagramOpen(true)} className="flex size-9 pointer-coarse:size-10 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground">
              <Shapes className="size-[18px]" />
            </button>
          </Tip>
          <Tip label="Toggle grid" shortcut="⌘'" side="right">
            <button aria-label="Toggle grid" aria-pressed={grid} onClick={() => setAppFlag("gridModeEnabled", !grid)} className={cn("flex size-9 pointer-coarse:size-10 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground", grid && "text-accent")}>
              <Grid3x3 className="size-[18px]" />
            </button>
          </Tip>
          <Tip label="Snap to objects" side="right">
            <button aria-label="Snap to objects" aria-pressed={snap} onClick={() => setAppFlag("objectsSnapModeEnabled", !snap)} className={cn("flex size-9 pointer-coarse:size-10 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground", snap && "text-accent")}>
              <Magnet className="size-[18px]" />
            </button>
          </Tip>
        </nav>

        <div ref={setHostEl} className={cn("folio-canvas relative min-w-0 flex-1", propsHidden && "folio-props-hidden")} onDropCapture={onDropCapture} data-testid="canvas-host">
          <Excalidraw
            excalidrawAPI={onApi}
            initialData={initialData}
            onChange={onChange as never}
            theme={resolvedTheme === "dark" ? "dark" : "light"}
            name={title}
            gridModeEnabled={grid}
            UIOptions={{
              canvasActions: { loadScene: false, saveToActiveFile: false, export: false, saveAsImage: false, toggleTheme: false, clearCanvas: true, changeViewBackgroundColor: true },
              tools: { image: true },
            }}
            autoFocus
          />
          <CanvasScrollbars api={excalidraw} />
          <SelectionActions api={excalidraw} host={hostEl} />
          <PropertiesToggle host={hostEl} hidden={propsHidden} onHiddenChange={setPropsHidden} />
          <div className="pointer-events-none absolute bottom-16 left-1/2 z-10 flex -translate-x-1/2 flex-col items-center gap-2">
            {recovery ? (
              <RecoveryBanner
                at={recovery.at}
                onRestore={() => {
                  const c = recovery.content as CanvasContent;
                  Object.entries(c.files ?? {}).forEach(([k, v]) => uploaded.current.set(k, v));
                  apiRef.current?.updateScene({ elements: c.elements as never });
                  void loadStoredFiles(apiRef.current!, c.files ?? {});
                  setTitle(recovery.title);
                  titleRef.current = recovery.title;
                  setRecovery(null);
                  markDirty();
                }}
                onDiscard={() => {
                  clearBackup(item.id);
                  setRecovery(null);
                }}
              />
            ) : null}
            {loadingFiles ? (
              <div className="pointer-events-auto flex items-center gap-2 rounded-md border border-border bg-surface px-3 py-1.5 text-[12px] text-muted-foreground shadow-pop">
                <Spinner className="size-3" /> Loading images…
              </div>
            ) : null}
            <UploadTray uploads={uploads} onRetry={retryUpload} />
          </div>
        </div>
        <ShapeLibraryPanel open={libraryOpen} onClose={() => setLibraryOpen(false)} onInsert={(id) => void insertShape(id)} dark={resolvedTheme === "dark"} />
      </div>

      <input
        ref={imageInput}
        type="file"
        accept={ACCEPTED_IMAGE_TYPES.join(",")}
        multiple
        hidden
        data-testid="canvas-image-input"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          void insertImages(files);
        }}
      />
      <input
        ref={importInput}
        type="file"
        accept=".excalidraw,.json,application/json"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void importJson(f);
        }}
      />
      <ShareDialog itemId={item.id} title={title} open={shareOpen} onOpenChange={setShareOpen} />
      <VersionHistoryDialog itemId={item.id} open={historyOpen} onOpenChange={setHistoryOpen} beforeRestore={() => autosave.saveNow()} />
      <DiagramDialog
        open={diagramOpen}
        onOpenChange={setDiagramOpen}
        onInsert={async (skeleton, files) => {
          const a = apiRef.current;
          if (!a) return;
          if (files.length) a.addFiles(files);
          // Place new diagrams beside existing content instead of on top of it.
          const existing = a.getSceneElements() as unknown as El[];
          let at = viewportCenter();
          if (existing.length) {
            const { convertToExcalidrawElements } = await lib();
            const probe = convertToExcalidrawElements(skeleton as never) as unknown as El[];
            const w = Math.max(...probe.map((e) => e.x + e.width)) - Math.min(...probe.map((e) => e.x));
            const right = Math.max(...existing.map((e) => e.x + e.width));
            const top = Math.min(...existing.map((e) => e.y));
            const h = Math.max(...probe.map((e) => e.y + e.height)) - Math.min(...probe.map((e) => e.y));
            at = { x: right + 160 + w / 2, y: top + h / 2 };
          }
          const els = await appendElements(skeleton, at);
          if (els.length) apiRef.current?.scrollToContent(els as never, { fitToContent: true, animate: true });
        }}
      />
    </div>
  );
}
