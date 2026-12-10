"use client";
import dynamic from "next/dynamic";
import { Spinner } from "@/components/ui/spinner";
import type { CanvasItem } from "@/features/canvas/canvas-editor";

// The editor touches window/canvas APIs, so it is client-only.
const CanvasEditor = dynamic(() => import("@/features/canvas/canvas-editor").then((m) => m.CanvasEditor), {
  ssr: false,
  loading: () => (
    <div className="flex h-dvh items-center justify-center text-muted-foreground">
      <Spinner />
    </div>
  ),
});

export function CanvasEditorLoader({ item }: { item: CanvasItem }) {
  return <CanvasEditor item={item} />;
}
