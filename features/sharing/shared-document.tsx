"use client";
import * as React from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import { Printer } from "lucide-react";
import type { DocumentContent } from "@/lib/content";
import { Button } from "@/components/ui/button";
import { buildExtensions } from "@/features/documents/extensions";
import { ShareHeader } from "@/features/sharing/share-header";
import type { ShareMeta } from "@/features/sharing/shared-viewers";

export function SharedDocument({ token, content, meta }: { token: string; content: DocumentContent; meta: ShareMeta }) {
  const editor = useEditor({
    immediatelyRender: false,
    editable: false,
    extensions: buildExtensions({ figure: { resolveSrc: (id) => `/api/share/${token}/files/${id}` } }),
    content,
    editorProps: { attributes: { "data-testid": "shared-doc" } },
  });
  return (
    <div className="flex min-h-dvh flex-col">
      <ShareHeader meta={meta}>
        <Button variant="ghost" size="sm" onClick={() => window.print()}>
          <Printer /> Print / PDF
        </Button>
      </ShareHeader>
      <article className="mx-auto w-full max-w-[760px] px-8 pb-24 pt-14">
        <h1 className="mb-6 text-[2.25rem] font-semibold leading-tight tracking-tight">{meta.title}</h1>
        <div className="folio-prose">
          <EditorContent editor={editor} />
        </div>
      </article>
    </div>
  );
}
