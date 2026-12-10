"use client";
import * as React from "react";
import { createRoot, type Root } from "react-dom/client";
import { Extension, type Editor, type Range } from "@tiptap/core";
import Suggestion, { type SuggestionProps, type SuggestionKeyDownProps } from "@tiptap/suggestion";
import { PluginKey } from "@tiptap/pm/state";
import {
  CheckSquare, Code2, Heading1, Heading2, Heading3, ImagePlus, List, ListOrdered, Minus, Pilcrow, Quote, Table,
} from "lucide-react";
import { cn } from "@/lib/utils";

export type SlashItem = {
  title: string;
  hint: string;
  keywords: string[];
  icon: React.ComponentType<{ className?: string }>;
  run: (editor: Editor, range: Range) => void;
};

export const slashItems = (opts: { onImage: () => void }): SlashItem[] => [
  { title: "Text", hint: "Plain paragraph", keywords: ["paragraph", "p"], icon: Pilcrow, run: (e, r) => e.chain().focus().deleteRange(r).setParagraph().run() },
  { title: "Heading 1", hint: "Large section heading", keywords: ["h1", "title"], icon: Heading1, run: (e, r) => e.chain().focus().deleteRange(r).setHeading({ level: 1 }).run() },
  { title: "Heading 2", hint: "Medium section heading", keywords: ["h2"], icon: Heading2, run: (e, r) => e.chain().focus().deleteRange(r).setHeading({ level: 2 }).run() },
  { title: "Heading 3", hint: "Small section heading", keywords: ["h3"], icon: Heading3, run: (e, r) => e.chain().focus().deleteRange(r).setHeading({ level: 3 }).run() },
  { title: "Bulleted list", hint: "Simple bullet list", keywords: ["ul", "bullet"], icon: List, run: (e, r) => e.chain().focus().deleteRange(r).toggleBulletList().run() },
  { title: "Numbered list", hint: "Ordered list", keywords: ["ol", "ordered"], icon: ListOrdered, run: (e, r) => e.chain().focus().deleteRange(r).toggleOrderedList().run() },
  { title: "Checklist", hint: "Track tasks", keywords: ["todo", "task", "check"], icon: CheckSquare, run: (e, r) => e.chain().focus().deleteRange(r).toggleTaskList().run() },
  { title: "Quote", hint: "Blockquote", keywords: ["blockquote", "citation"], icon: Quote, run: (e, r) => e.chain().focus().deleteRange(r).toggleBlockquote().run() },
  { title: "Code block", hint: "With syntax highlighting", keywords: ["code", "pre", "snippet"], icon: Code2, run: (e, r) => e.chain().focus().deleteRange(r).toggleCodeBlock().run() },
  { title: "Table", hint: "3 × 3 table with header", keywords: ["table", "grid"], icon: Table, run: (e, r) => e.chain().focus().deleteRange(r).insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run() },
  { title: "Image", hint: "Upload a screenshot or image", keywords: ["image", "picture", "screenshot", "photo"], icon: ImagePlus, run: (e, r) => { e.chain().focus().deleteRange(r).run(); opts.onImage(); } },
  { title: "Divider", hint: "Horizontal rule", keywords: ["hr", "line", "separator"], icon: Minus, run: (e, r) => e.chain().focus().deleteRange(r).setHorizontalRule().run() },
];

type MenuHandle = { onKeyDown: (e: KeyboardEvent) => boolean };

const SlashMenu = React.forwardRef<MenuHandle, { items: SlashItem[]; command: (i: SlashItem) => void }>(function SlashMenu({ items, command }, ref) {
  const [index, setIndex] = React.useState(0);
  const listRef = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => setIndex(0), [items]);
  React.useEffect(() => {
    listRef.current?.querySelector(`[data-index="${index}"]`)?.scrollIntoView({ block: "nearest" });
  }, [index]);
  React.useImperativeHandle(ref, () => ({
    onKeyDown: (e) => {
      if (!items.length) return false;
      if (e.key === "ArrowDown") return setIndex((i) => (i + 1) % items.length), true;
      if (e.key === "ArrowUp") return setIndex((i) => (i - 1 + items.length) % items.length), true;
      if (e.key === "Enter" || e.key === "Tab") return command(items[index]), true;
      return false;
    },
  }));
  if (!items.length) {
    return <div className="w-64 rounded-md border border-border bg-surface p-3 text-[12px] text-muted-foreground shadow-pop">No matching blocks</div>;
  }
  return (
    <div ref={listRef} className="max-h-80 w-64 overflow-y-auto rounded-md border border-border bg-surface p-1 shadow-pop" data-testid="slash-menu" role="listbox">
      <div className="px-2 py-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Blocks</div>
      {items.map((item, i) => (
        <button
          key={item.title}
          data-index={i}
          role="option"
          aria-selected={i === index}
          onMouseEnter={() => setIndex(i)}
          onMouseDown={(e) => {
            e.preventDefault();
            command(item);
          }}
          className={cn("flex w-full items-center gap-2.5 rounded px-2 py-1.5 text-left", i === index && "bg-muted")}
        >
          <span className="flex size-8 items-center justify-center rounded border border-border bg-surface-2">
            <item.icon className="size-4 text-muted-foreground" />
          </span>
          <span>
            <span className="block text-[13px] font-medium">{item.title}</span>
            <span className="block text-[11px] text-muted-foreground">{item.hint}</span>
          </span>
        </button>
      ))}
    </div>
  );
});

export const SlashCommand = Extension.create<{ getItems: () => SlashItem[] }>({
  name: "slashCommand",
  addOptions() {
    return { getItems: () => [] };
  },
  addProseMirrorPlugins() {
    return [
      Suggestion<SlashItem, SlashItem>({
        editor: this.editor,
        char: "/",
        pluginKey: new PluginKey("slashCommand"),
        startOfLine: false,
        allowSpaces: false,
        allow: ({ state, range }) => {
          const $from = state.doc.resolve(range.from);
          return $from.parent.type.name !== "codeBlock";
        },
        items: ({ query }) => {
          const q = query.toLowerCase();
          return this.options
            .getItems()
            .filter((i) => !q || i.title.toLowerCase().includes(q) || i.keywords.some((k) => k.startsWith(q)))
            .slice(0, 12);
        },
        command: ({ editor, range, props }) => props.run(editor, range),
        render: () => {
          let el: HTMLDivElement | null = null;
          let root: Root | null = null;
          const ref = React.createRef<MenuHandle>();
          const place = (props: SuggestionProps<SlashItem, SlashItem>) => {
            const rect = props.clientRect?.();
            if (!rect || !el) return;
            const below = window.innerHeight - rect.bottom > 340;
            el.style.left = `${Math.min(rect.left, window.innerWidth - 272)}px`;
            el.style.top = below ? `${rect.bottom + 6}px` : `${Math.max(8, rect.top - 6 - Math.min(330, el.offsetHeight || 330))}px`;
          };
          const renderMenu = (props: SuggestionProps<SlashItem, SlashItem>) =>
            root?.render(<SlashMenu ref={ref} items={props.items} command={(i) => props.command(i)} />);
          return {
            onStart: (props) => {
              el = document.createElement("div");
              el.style.position = "fixed";
              el.style.zIndex = "60";
              document.body.appendChild(el);
              root = createRoot(el);
              renderMenu(props);
              requestAnimationFrame(() => place(props));
            },
            onUpdate: (props) => {
              renderMenu(props);
              place(props);
            },
            onKeyDown: ({ event }: SuggestionKeyDownProps) => {
              if (event.key === "Escape") {
                el?.remove();
                return true;
              }
              return ref.current?.onKeyDown(event) ?? false;
            },
            onExit: () => {
              const r = root;
              const e = el;
              setTimeout(() => {
                r?.unmount();
                e?.remove();
              });
              root = null;
              el = null;
            },
          };
        },
      }),
    ];
  },
});
