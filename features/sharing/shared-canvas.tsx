"use client";
import * as React from "react";
import { useTheme } from "next-themes";
import { Excalidraw } from "@excalidraw/excalidraw";
import "@excalidraw/excalidraw/index.css";
import type { BinaryFileData, ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import { Maximize } from "lucide-react";
import type { CanvasContent } from "@/lib/content";
import { Button } from "@/components/ui/button";
import { ShareHeader } from "@/features/sharing/share-header";
import type { ShareMeta } from "@/features/sharing/shared-viewers";

if (typeof window !== "undefined") {
  (window as unknown as { EXCALIDRAW_ASSET_PATH: string }).EXCALIDRAW_ASSET_PATH = "/excalidraw-assets/";
}

export function SharedCanvas({ token, content, meta }: { token: string; content: CanvasContent; meta: ShareMeta }) {
  const { resolvedTheme } = useTheme();
  const apiRef = React.useRef<ExcalidrawImperativeAPI | null>(null);

  const onApi = React.useCallback(
    (api: ExcalidrawImperativeAPI) => {
      apiRef.current = api;
      Object.entries(content.files ?? {}).forEach(async ([fileId, ref]) => {
        const res = await fetch(`/api/share/${token}/files/${ref.attachmentId}`);
        if (!res.ok) return;
        const blob = await res.blob();
        const dataURL = await new Promise<string>((r) => {
          const fr = new FileReader();
          fr.onload = () => r(fr.result as string);
          fr.readAsDataURL(blob);
        });
        api.addFiles([{ id: fileId as BinaryFileData["id"], dataURL: dataURL as BinaryFileData["dataURL"], mimeType: ref.mimeType as BinaryFileData["mimeType"], created: Date.now() }]);
      });
    },
    [content.files, token],
  );

  return (
    <div className="flex h-dvh flex-col">
      <ShareHeader meta={meta}>
        <Button variant="ghost" size="sm" onClick={() => apiRef.current?.scrollToContent(undefined, { fitToContent: true, animate: true })}>
          <Maximize /> Fit
        </Button>
      </ShareHeader>
      <div className="folio-canvas folio-canvas-viewer relative min-h-0 flex-1" data-testid="shared-canvas">
        <Excalidraw
          excalidrawAPI={onApi}
          initialData={{ elements: content.elements as never, appState: { viewBackgroundColor: content.appState?.viewBackgroundColor as string }, scrollToContent: true }}
          viewModeEnabled
          theme={resolvedTheme === "dark" ? "dark" : "light"}
          UIOptions={{ canvasActions: { loadScene: false, saveToActiveFile: false, export: false, saveAsImage: false, toggleTheme: false, clearCanvas: false, changeViewBackgroundColor: false } }}
        />
      </div>
    </div>
  );
}
