"use client";
import type { AnyExtension } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { TableKit } from "@tiptap/extension-table";
import { Placeholder } from "@tiptap/extensions";
import CodeBlockLowlight from "@tiptap/extension-code-block-lowlight";
import { common, createLowlight } from "lowlight";
import { FigureImage, type FigureImageOptions } from "@/features/documents/figure-image";
import { SlashCommand, type SlashItem } from "@/features/documents/slash-command";

export const lowlight = createLowlight(common);

export function buildExtensions(opts: {
  figure: FigureImageOptions;
  slashItems?: () => SlashItem[];
  placeholder?: string;
}): AnyExtension[] {
  const exts: AnyExtension[] = [
    StarterKit.configure({
      codeBlock: false,
      heading: { levels: [1, 2, 3] },
      link: { openOnClick: false, autolink: true, linkOnPaste: true, HTMLAttributes: { rel: "noopener noreferrer nofollow", target: "_blank" } },
      dropcursor: { color: "var(--accent)", width: 2 },
    }),
    CodeBlockLowlight.configure({ lowlight, defaultLanguage: null }),
    TaskList,
    TaskItem.configure({ nested: true }),
    TableKit.configure({ table: { resizable: true, HTMLAttributes: { class: "folio-table" } } }),
    FigureImage.configure(opts.figure),
  ];
  if (opts.placeholder) {
    exts.push(
      Placeholder.configure({
        placeholder: ({ node }) =>
          node.type.name === "heading" ? `Heading ${node.attrs.level}` : (opts.placeholder ?? ""),
        includeChildren: false,
      }),
    );
  }
  if (opts.slashItems) exts.push(SlashCommand.configure({ getItems: opts.slashItems }));
  return exts;
}
