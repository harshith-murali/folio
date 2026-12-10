"use client";
import dynamic from "next/dynamic";
import { Spinner } from "@/components/ui/spinner";
import type { CanvasContent, DocumentContent } from "@/lib/content";

export type ShareMeta = { title: string; owner: string; lastEditedAt: string };

const loading = () => (
  <div className="flex h-dvh items-center justify-center text-muted-foreground">
    <Spinner />
  </div>
);

const SharedCanvas = dynamic(() => import("@/features/sharing/shared-canvas").then((m) => m.SharedCanvas), { ssr: false, loading });
const SharedDocument = dynamic(() => import("@/features/sharing/shared-document").then((m) => m.SharedDocument), { ssr: false, loading });

export function SharedCanvasLoader(props: { token: string; content: CanvasContent; meta: ShareMeta }) {
  return <SharedCanvas {...props} />;
}
export function SharedDocumentLoader(props: { token: string; content: DocumentContent; meta: ShareMeta }) {
  return <SharedDocument {...props} />;
}
