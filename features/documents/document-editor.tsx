"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import { Popover } from "radix-ui";
import { toast } from "sonner";
import {
  Bold, CheckSquare, ChevronDown, Code, Code2, Copy, Download, FileCode, FileText, History, ImagePlus, Italic, Link2, List, ListOrdered,
  Minus, MoreHorizontal, Printer, Quote, Redo2, Share2, Star, Strikethrough, Table, Trash2, Underline, Undo2,
} from "lucide-react";
import type { DocumentContent, DocNode } from "@/lib/content";
import { api, prepareImageForUpload, uploadImage } from "@/lib/api";
import { ACCEPTED_IMAGE_TYPES, MAX_UPLOAD_BYTES } from "@/lib/images";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Tip } from "@/components/ui/tooltip";
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { ShareDialog } from "@/features/sharing/share-dialog";
import { BackLink, RecoveryBanner, SaveIndicator, VersionHistoryDialog } from "@/features/editor/editor-chrome";
import { NOT_READY, clearBackup, readBackup, useAutosave, type LocalBackup } from "@/features/editor/use-autosave";
import { buildExtensions } from "@/features/documents/extensions";
import { slashItems } from "@/features/documents/slash-command";
import { uploadStore } from "@/features/documents/upload-store";
import { loadImageDataUrls, standaloneHtml, toMarkdown } from "@/features/documents/export";

export type DocItem = { id: string; title: string; content: DocumentContent; version: number; lastEditedAt: string; favorite: boolean };

const fileSrc = (id: string) => `/api/files/${id}`;
const isImage = (f: File) => (ACCEPTED_IMAGE_TYPES as readonly string[]).includes(f.type);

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
const safeName = (s: string) => s.replace(/[^\p{L}\p{N} ._-]+/gu, "").trim() || "document";

function findUploadPos(editor: Editor, uploadId: string) {
  let found: number | null = null;
  editor.state.doc.descendants((node, pos) => {
    if (found !== null) return false;
    if (node.type.name === "image" && node.attrs.uploadId === uploadId) found = pos;
    return true;
  });
  return found as number | null;
}

export function DocumentEditor({ item }: { item: DocItem }) {
  const router = useRouter();
  const [title, setTitle] = React.useState(item.title);
  const titleRef = React.useRef(item.title);
  const [favorite, setFavorite] = React.useState(item.favorite);
  const [shareOpen, setShareOpen] = React.useState(false);
  const [historyOpen, setHistoryOpen] = React.useState(false);
  const [recovery, setRecovery] = React.useState<LocalBackup | null>(() => {
    const backup = readBackup(item.id);
    return backup && backup.baseVersion === item.version && backup.at > new Date(item.lastEditedAt).getTime() ? backup : null;
  });
  const imageInput = React.useRef<HTMLInputElement>(null);
  const replaceTarget = React.useRef<{ getPos: () => number | undefined } | null>(null);
  const editorRef = React.useRef<Editor | null>(null);
  const markDirtyRef = React.useRef<() => void>(() => {});

  // ───────────── Uploads ─────────────
  const runUpload = React.useCallback(async (uploadId: string) => {
    const st = uploadStore.get(uploadId);
    const editor = editorRef.current;
    if (!st || !editor) return;
    uploadStore.set(uploadId, { progress: 0, error: undefined });
    try {
      const blob = await prepareImageForUpload(st.file, MAX_UPLOAD_BYTES);
      const res = await uploadImage(blob, item.id, (p) => uploadStore.set(uploadId, { progress: p }));
      const pos = findUploadPos(editor, uploadId);
      if (pos !== null) {
        const node = editor.state.doc.nodeAt(pos)!;
        editor.view.dispatch(editor.state.tr.setNodeMarkup(pos, undefined, { ...node.attrs, attachmentId: res.id, uploadId: null }));
      }
      // Keep the local preview briefly so the swap to the stored image doesn't flicker.
      setTimeout(() => uploadStore.delete(uploadId), 1500);
      markDirtyRef.current();
    } catch (e) {
      uploadStore.set(uploadId, { error: (e as Error).message || "Upload failed" });
      toast.error("Image upload failed", { description: (e as Error).message });
    }
  }, [item.id]);

  const insertImages = React.useCallback(
    (files: File[], pos?: number) => {
      const editor = editorRef.current;
      if (!editor) return;
      const images = files.filter(isImage);
      if (images.length < files.length) toast.error("Some files were skipped", { description: "Only PNG, JPEG, WebP and GIF images are supported." });
      let at = pos;
      for (const file of images) {
        const uploadId = crypto.randomUUID();
        uploadStore.set(uploadId, { previewUrl: URL.createObjectURL(file), file, progress: 0 });
        editor.commands.insertFigure({ uploadId, alt: "" }, at);
        if (at !== undefined) at = editor.state.selection.to;
        void runUpload(uploadId);
      }
    },
    [runUpload],
  );

  const replaceImage = React.useCallback(
    async (file: File) => {
      const editor = editorRef.current;
      const target = replaceTarget.current;
      replaceTarget.current = null;
      if (!editor || !target || !isImage(file)) return;
      const pos = target.getPos();
      if (pos === undefined) return;
      const node = editor.state.doc.nodeAt(pos);
      if (!node) return;
      const uploadId = crypto.randomUUID();
      uploadStore.set(uploadId, { previewUrl: URL.createObjectURL(file), file, progress: 0 });
      editor.view.dispatch(editor.state.tr.setNodeMarkup(pos, undefined, { ...node.attrs, uploadId }));
      await runUpload(uploadId);
    },
    [runUpload],
  );

  const openImagePicker = React.useCallback(() => imageInput.current?.click(), []);
  const startReplace = React.useCallback((t: { getPos: () => number | undefined }) => {
    replaceTarget.current = t;
    imageInput.current?.click();
  }, []);
  // Tiptap only invokes these callbacks from user events (never during render), which the
  // React Compiler can't infer through the extension config objects.
  // eslint-disable-next-line react-hooks/refs
  const slash = React.useMemo(() => slashItems({ onImage: openImagePicker }), [openImagePicker]);

  const editor = useEditor({
    immediatelyRender: false,
    // eslint-disable-next-line react-hooks/refs -- see note above
    extensions: buildExtensions({
      figure: {
        resolveSrc: fileSrc,
        onReplace: startReplace,
        onRetry: (id) => void runUpload(id),
      },
      slashItems: () => slash,
      placeholder: "Write something, or press “/” for blocks…",
    }),
    content: item.content,
    editorProps: {
      attributes: { class: "focus:outline-none", "data-testid": "doc-editor", spellcheck: "true" },
      handlePaste: (_view, event) => {
        const files = Array.from(event.clipboardData?.files ?? []).filter((f) => f.type.startsWith("image/"));
        if (!files.length) return false;
        event.preventDefault();
        insertImages(files);
        return true;
      },
      handleDrop: (view, event, _slice, moved) => {
        if (moved) return false;
        const files = Array.from(event.dataTransfer?.files ?? []).filter((f) => f.type.startsWith("image/"));
        if (!files.length) return false;
        event.preventDefault();
        const coords = view.posAtCoords({ left: event.clientX, top: event.clientY });
        insertImages(files, coords?.pos);
        return true;
      },
    },
    onUpdate: () => markDirtyRef.current(),
  });
  React.useLayoutEffect(() => {
    editorRef.current = editor;
  }, [editor]);

  const getContent = React.useCallback(() => {
    const ed = editorRef.current;
    if (!ed) return NOT_READY;
    if (uploadStore.pendingCount() > 0) {
      // Only block while an upload that is still in this document is running.
      let blocking = false;
      ed.state.doc.descendants((n) => {
        if (n.type.name === "image" && n.attrs.uploadId && !n.attrs.attachmentId) {
          const st = uploadStore.get(n.attrs.uploadId);
          if (st && !st.error) blocking = true;
        }
        return !blocking;
      });
      if (blocking) return NOT_READY;
    }
    return ed.getJSON();
  }, []);

  const autosave = useAutosave({
    itemId: item.id,
    initialVersion: item.version,
    initialSavedAt: item.lastEditedAt,
    getContent,
    getTitle: () => titleRef.current,
    debounceMs: 1000,
    maxWaitMs: 5000,
  });
  React.useLayoutEffect(() => {
    markDirtyRef.current = autosave.markDirty;
  }, [autosave.markDirty]);

  // Drop a stale local backup (older than what the server already has).
  React.useEffect(() => {
    if (!recovery && readBackup(item.id)) clearBackup(item.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only on mount
  }, []);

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

  const uploading = React.useSyncExternalStore(uploadStore.subscribe, () => uploadStore.pendingCount(), () => 0);

  // ───────────── Export ─────────────
  async function exportAs(kind: "md" | "html" | "copy" | "pdf") {
    if (!editor) return;
    await autosave.saveNow();
    const name = safeName(titleRef.current);
    if (kind === "pdf") {
      window.print();
      return;
    }
    const json = editor.getJSON() as DocNode;
    const images = await loadImageDataUrls(json, fileSrc);
    const inlineSrc = (id: string) => images.get(id) ?? `${location.origin}${fileSrc(id)}`;
    const html = editor.getHTML().replace(/src="\/api\/files\/([A-Za-z0-9_-]+)"/g, (_m, id) => `src="${inlineSrc(id)}"`);
    if (kind === "md") {
      const md = `# ${titleRef.current}\n\n` + toMarkdown(json, inlineSrc);
      return download(new Blob([md], { type: "text/markdown" }), `${name}.md`);
    }
    if (kind === "html") return download(new Blob([standaloneHtml(titleRef.current, html)], { type: "text/html" }), `${name}.html`);
    try {
      await navigator.clipboard.write([
        new ClipboardItem({
          "text/html": new Blob([`<h1>${titleRef.current}</h1>${html}`], { type: "text/html" }),
          "text/plain": new Blob([`${titleRef.current}\n\n${editor.getText({ blockSeparator: "\n\n" })}`], { type: "text/plain" }),
        }),
      ]);
      toast.success("Document copied", { description: "Paste it into an email, Notion, Google Docs…" });
    } catch {
      toast.error("Clipboard access was blocked by the browser");
    }
  }

  async function toggleFavorite() {
    const next = !favorite;
    setFavorite(next);
    await api(`/api/items/${item.id}`, { method: "PATCH", json: { favorite: next } }).catch(() => setFavorite(!next));
  }

  return (
    <div className="flex h-dvh flex-col bg-background">
      <header className="no-print flex h-12 shrink-0 items-center gap-2 border-b border-border bg-surface px-2">
        <BackLink />
        <span className="min-w-0 truncate px-1 text-[13px] text-muted-foreground">{title || "Untitled document"}</span>
        <SaveIndicator
          status={autosave.status}
          lastSavedAt={autosave.lastSavedAt}
          error={autosave.error}
          onRetry={() => autosave.saveNow()}
          onOverwrite={() => autosave.overwrite()}
          onReload={() => window.location.reload()}
          uploading={uploading}
        />
        <div className="ml-auto flex items-center gap-1">
          <Tip label={favorite ? "Unfavorite" : "Favorite"}>
            <Button variant="ghost" size="icon-sm" onClick={toggleFavorite} aria-label="Favorite">
              <Star className={cn(favorite && "fill-warning text-warning")} />
            </Button>
          </Tip>
          <Menu>
            <MenuTrigger asChild>
              <Button variant="ghost" size="sm" data-testid="export-menu">
                <Download /> Export
              </Button>
            </MenuTrigger>
            <MenuContent align="end" className="w-52">
              <MenuItem onSelect={() => exportAs("pdf")}>
                <Printer /> PDF (print)
              </MenuItem>
              <MenuItem onSelect={() => exportAs("md")} data-testid="export-md">
                <FileText /> Markdown
              </MenuItem>
              <MenuItem onSelect={() => exportAs("html")} data-testid="export-html">
                <FileCode /> HTML
              </MenuItem>
              <MenuSeparator />
              <MenuItem onSelect={() => exportAs("copy")}>
                <Copy /> Copy content
              </MenuItem>
            </MenuContent>
          </Menu>
          <Button variant="primary" size="sm" onClick={() => setShareOpen(true)} data-testid="share-button">
            <Share2 /> Share
          </Button>
          <Menu>
            <MenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label="More actions">
                <MoreHorizontal />
              </Button>
            </MenuTrigger>
            <MenuContent align="end" className="w-52">
              <MenuItem onSelect={() => setHistoryOpen(true)}>
                <History /> Version history
              </MenuItem>
              <MenuItem
                onSelect={async () => {
                  await autosave.saveNow();
                  const copy = await api<{ id: string }>(`/api/items/${item.id}/duplicate`, { method: "POST" });
                  router.push(`/doc/${copy.id}`);
                }}
              >
                <Copy /> Duplicate
              </MenuItem>
              <MenuSeparator />
              <MenuItem
                danger
                onSelect={async () => {
                  await autosave.saveNow();
                  await api(`/api/items/${item.id}`, { method: "PATCH", json: { trashed: true } });
                  toast.success("Moved to trash");
                  router.push("/home");
                }}
              >
                <Trash2 /> Move to trash
              </MenuItem>
            </MenuContent>
          </Menu>
        </div>
      </header>

      {editor ? <FormatToolbar editor={editor} onImage={() => imageInput.current?.click()} /> : <div className="h-11 border-b border-border" />}

      <div className="min-h-0 flex-1 overflow-y-auto" id="doc-scroll">
        <article className="mx-auto w-full max-w-[760px] px-8 pb-24 pt-14">
          {recovery ? (
            <div className="no-print mb-6">
              <RecoveryBanner
                at={recovery.at}
                onRestore={() => {
                  editor?.commands.setContent(recovery.content as DocumentContent, { emitUpdate: true });
                  setTitle(recovery.title);
                  titleRef.current = recovery.title;
                  setRecovery(null);
                  autosave.markDirty();
                }}
                onDiscard={() => {
                  clearBackup(item.id);
                  setRecovery(null);
                }}
              />
            </div>
          ) : null}
          <textarea
            value={title}
            rows={1}
            onChange={(e) => {
              const v = e.target.value.replace(/\n/g, "");
              setTitle(v);
              titleRef.current = v;
              autosave.markDirty();
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" || (e.key === "ArrowDown" && !e.shiftKey)) {
                e.preventDefault();
                editor?.commands.focus("start");
              }
            }}
            placeholder="Untitled"
            maxLength={200}
            aria-label="Document title"
            data-testid="doc-title"
            className="field-sizing-content mb-6 w-full resize-none overflow-hidden bg-transparent text-[2.25rem] font-semibold leading-tight tracking-tight outline-none placeholder:text-muted-foreground/40"
          />
          <div className="folio-prose">
            <EditorContent editor={editor} />
          </div>
        </article>
      </div>

      <input
        ref={imageInput}
        type="file"
        accept={ACCEPTED_IMAGE_TYPES.join(",")}
        multiple
        hidden
        data-testid="doc-image-input"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (replaceTarget.current && files[0]) void replaceImage(files[0]);
          else insertImages(files);
        }}
      />
      <ShareDialog itemId={item.id} title={title || "Untitled"} open={shareOpen} onOpenChange={setShareOpen} />
      <VersionHistoryDialog itemId={item.id} open={historyOpen} onOpenChange={setHistoryOpen} beforeRestore={() => autosave.saveNow()} />
    </div>
  );
}

function ToolButton({ label, shortcut, active, onClick, children, disabled, testId }: { label: string; shortcut?: string; active?: boolean; onClick: () => void; children: React.ReactNode; disabled?: boolean; testId?: string }) {
  return (
    <Tip label={label} shortcut={shortcut}>
      <button
        type="button"
        aria-label={label}
        aria-pressed={active}
        disabled={disabled}
        data-testid={testId}
        onMouseDown={(e) => e.preventDefault()}
        onClick={onClick}
        className={cn(
          "flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-40 [&_svg]:size-4",
          active && "bg-muted text-foreground",
        )}
      >
        {children}
      </button>
    </Tip>
  );
}

const Sep = () => <span className="mx-1 h-5 w-px shrink-0 bg-border" />;

function FormatToolbar({ editor, onImage }: { editor: Editor; onImage: () => void }) {
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive("bold"),
      italic: e.isActive("italic"),
      underline: e.isActive("underline"),
      strike: e.isActive("strike"),
      code: e.isActive("code"),
      link: e.isActive("link"),
      bullet: e.isActive("bulletList"),
      ordered: e.isActive("orderedList"),
      task: e.isActive("taskList"),
      quote: e.isActive("blockquote"),
      codeBlock: e.isActive("codeBlock"),
      table: e.isActive("table"),
      h1: e.isActive("heading", { level: 1 }),
      h2: e.isActive("heading", { level: 2 }),
      h3: e.isActive("heading", { level: 3 }),
      canUndo: e.can().undo(),
      canRedo: e.can().redo(),
      language: (e.getAttributes("codeBlock").language as string) ?? "",
    }),
  });
  const mod = typeof navigator !== "undefined" && /Mac/.test(navigator.platform) ? "⌘" : "Ctrl+";
  const blockLabel = s.h1 ? "Heading 1" : s.h2 ? "Heading 2" : s.h3 ? "Heading 3" : "Text";
  const c = () => editor.chain().focus();

  return (
    <div className="no-print flex h-11 shrink-0 items-center gap-0.5 overflow-x-auto border-b border-border bg-surface px-3" role="toolbar" aria-label="Formatting">
      <ToolButton label="Undo" shortcut={`${mod}Z`} onClick={() => c().undo().run()} disabled={!s.canUndo}>
        <Undo2 />
      </ToolButton>
      <ToolButton label="Redo" shortcut={`${mod}⇧Z`} onClick={() => c().redo().run()} disabled={!s.canRedo}>
        <Redo2 />
      </ToolButton>
      <Sep />
      <Menu>
        <MenuTrigger className="flex h-8 w-28 items-center justify-between rounded-md px-2 text-[13px] hover:bg-muted" data-testid="block-type">
          {blockLabel} <ChevronDown className="size-3.5 text-muted-foreground" />
        </MenuTrigger>
        <MenuContent align="start" className="w-44" onCloseAutoFocus={(e) => { e.preventDefault(); editor.commands.focus(); }}>
          <MenuItem onSelect={() => c().setParagraph().run()}>Text</MenuItem>
          <MenuItem onSelect={() => c().toggleHeading({ level: 1 }).run()} className="text-[16px] font-semibold" shortcut={`${mod}⌥1`}>
            Heading 1
          </MenuItem>
          <MenuItem onSelect={() => c().toggleHeading({ level: 2 }).run()} className="text-[14px] font-semibold" shortcut={`${mod}⌥2`}>
            Heading 2
          </MenuItem>
          <MenuItem onSelect={() => c().toggleHeading({ level: 3 }).run()} className="font-semibold" shortcut={`${mod}⌥3`}>
            Heading 3
          </MenuItem>
        </MenuContent>
      </Menu>
      <Sep />
      <ToolButton label="Bold" shortcut={`${mod}B`} active={s.bold} onClick={() => c().toggleBold().run()} testId="fmt-bold">
        <Bold />
      </ToolButton>
      <ToolButton label="Italic" shortcut={`${mod}I`} active={s.italic} onClick={() => c().toggleItalic().run()}>
        <Italic />
      </ToolButton>
      <ToolButton label="Underline" shortcut={`${mod}U`} active={s.underline} onClick={() => c().toggleUnderline().run()}>
        <Underline />
      </ToolButton>
      <ToolButton label="Strikethrough" shortcut={`${mod}⇧S`} active={s.strike} onClick={() => c().toggleStrike().run()}>
        <Strikethrough />
      </ToolButton>
      <ToolButton label="Inline code" shortcut={`${mod}E`} active={s.code} onClick={() => c().toggleCode().run()}>
        <Code />
      </ToolButton>
      <LinkButton editor={editor} active={s.link} />
      <Sep />
      <ToolButton label="Bulleted list" shortcut={`${mod}⇧8`} active={s.bullet} onClick={() => c().toggleBulletList().run()}>
        <List />
      </ToolButton>
      <ToolButton label="Numbered list" shortcut={`${mod}⇧7`} active={s.ordered} onClick={() => c().toggleOrderedList().run()}>
        <ListOrdered />
      </ToolButton>
      <ToolButton label="Checklist" shortcut={`${mod}⇧9`} active={s.task} onClick={() => c().toggleTaskList().run()}>
        <CheckSquare />
      </ToolButton>
      <Sep />
      <ToolButton label="Quote" shortcut={`${mod}⇧B`} active={s.quote} onClick={() => c().toggleBlockquote().run()}>
        <Quote />
      </ToolButton>
      <ToolButton label="Code block" shortcut={`${mod}⌥C`} active={s.codeBlock} onClick={() => c().toggleCodeBlock().run()} testId="fmt-codeblock">
        <Code2 />
      </ToolButton>
      {s.codeBlock ? (
        <select
          value={s.language || ""}
          onChange={(e) => c().updateAttributes("codeBlock", { language: e.target.value || null }).run()}
          className="h-7 rounded-md border border-border bg-surface px-1.5 text-[12px]"
          aria-label="Code language"
        >
          <option value="">auto-detect</option>
          {["plaintext", "typescript", "javascript", "python", "go", "rust", "java", "sql", "bash", "json", "yaml", "css", "xml", "markdown", "cpp", "csharp"].map((l) => (
            <option key={l} value={l}>
              {l}
            </option>
          ))}
        </select>
      ) : null}
      <Menu>
        <MenuTrigger asChild>
          <button
            className={cn("flex h-8 items-center gap-0.5 rounded-md px-1.5 text-muted-foreground hover:bg-muted hover:text-foreground [&_svg]:size-4", s.table && "bg-muted text-foreground")}
            aria-label="Table"
            data-testid="fmt-table"
            onMouseDown={(e) => e.preventDefault()}
          >
            <Table /> <ChevronDown className="!size-3" />
          </button>
        </MenuTrigger>
        <MenuContent align="start" className="w-48" onCloseAutoFocus={(e) => { e.preventDefault(); editor.commands.focus(); }}>
          <MenuItem onSelect={() => c().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()} data-testid="table-insert">
            Insert table
          </MenuItem>
          <MenuSeparator />
          <MenuItem disabled={!s.table} onSelect={() => c().addRowAfter().run()}>Add row below</MenuItem>
          <MenuItem disabled={!s.table} onSelect={() => c().addColumnAfter().run()}>Add column right</MenuItem>
          <MenuItem disabled={!s.table} onSelect={() => c().deleteRow().run()}>Delete row</MenuItem>
          <MenuItem disabled={!s.table} onSelect={() => c().deleteColumn().run()}>Delete column</MenuItem>
          <MenuItem disabled={!s.table} onSelect={() => c().toggleHeaderRow().run()}>Toggle header row</MenuItem>
          <MenuSeparator />
          <MenuItem danger disabled={!s.table} onSelect={() => c().deleteTable().run()}>
            Delete table
          </MenuItem>
        </MenuContent>
      </Menu>
      <ToolButton label="Image" onClick={onImage} testId="fmt-image">
        <ImagePlus />
      </ToolButton>
      <ToolButton label="Divider" onClick={() => c().setHorizontalRule().run()}>
        <Minus />
      </ToolButton>
    </div>
  );
}

function LinkButton({ editor, active }: { editor: Editor; active: boolean }) {
  const [open, setOpenState] = React.useState(false);
  const [href, setHref] = React.useState("");
  const setOpen = (o: boolean) => {
    if (o) setHref((editor.getAttributes("link").href as string) ?? "");
    setOpenState(o);
  };
  const apply = () => {
    const v = href.trim();
    if (!v) editor.chain().focus().extendMarkRange("link").unsetLink().run();
    else {
      const url = /^(https?:|mailto:|\/|#)/i.test(v) ? v : `https://${v}`;
      if (editor.state.selection.empty && !active) editor.chain().focus().insertContent({ type: "text", text: v, marks: [{ type: "link", attrs: { href: url } }] }).run();
      else editor.chain().focus().extendMarkRange("link").setLink({ href: url }).run();
    }
    setOpen(false);
  };
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button
          aria-label="Link"
          onMouseDown={(e) => e.preventDefault()}
          className={cn("flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground [&_svg]:size-4", active && "bg-muted text-foreground")}
        >
          <Link2 />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content sideOffset={6} align="start" className="z-50 flex w-80 gap-2 rounded-md border border-border bg-surface p-2 shadow-pop">
          <input
            autoFocus
            value={href}
            onChange={(e) => setHref(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), apply())}
            placeholder="Paste or type a link"
            className="h-8 min-w-0 flex-1 rounded-md border border-input bg-surface px-2 text-[13px] focus-visible:outline-none"
          />
          <Button size="md" variant="primary" onClick={apply}>
            {href ? "Apply" : "Remove"}
          </Button>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
