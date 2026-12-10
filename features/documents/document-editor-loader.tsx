"use client";
import dynamic from "next/dynamic";
import { Spinner } from "@/components/ui/spinner";
import type { DocItem } from "@/features/documents/document-editor";

const DocumentEditor = dynamic(() => import("@/features/documents/document-editor").then((m) => m.DocumentEditor), {
  ssr: false,
  loading: () => (
    <div className="flex h-dvh items-center justify-center text-muted-foreground">
      <Spinner />
    </div>
  ),
});

export function DocumentEditorLoader({ item }: { item: DocItem }) {
  return <DocumentEditor item={item} />;
}
