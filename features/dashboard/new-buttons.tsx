"use client";
import { FileText, PenTool } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCreateItem } from "@/features/dashboard/create-menu";

export function NewButtons({ kinds = ["CANVAS", "DOCUMENT"], folderId }: { kinds?: ("CANVAS" | "DOCUMENT")[]; folderId?: string }) {
  const { create, pending } = useCreateItem();
  return (
    <>
      {kinds.includes("CANVAS") ? (
        <Button onClick={() => create("CANVAS", folderId)} disabled={pending} data-testid="create-canvas">
          <PenTool /> New canvas
        </Button>
      ) : null}
      {kinds.includes("DOCUMENT") ? (
        <Button onClick={() => create("DOCUMENT", folderId)} disabled={pending} data-testid="create-document">
          <FileText /> New document
        </Button>
      ) : null}
    </>
  );
}

export function QuickStart() {
  const { create, pending } = useCreateItem();
  const card = "group flex items-start gap-3 rounded-lg border border-border bg-surface p-4 text-left transition-colors hover:border-border-strong hover:bg-surface-2 disabled:opacity-60";
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <button className={card} onClick={() => create("CANVAS")} disabled={pending} data-testid="quick-canvas">
        <span className="flex size-9 items-center justify-center rounded-md bg-accent-soft text-accent">
          <PenTool className="size-4" />
        </span>
        <span>
          <span className="block text-[13px] font-semibold">New canvas</span>
          <span className="block text-[12px] text-muted-foreground">Whiteboard, sketches, flowcharts and architecture diagrams.</span>
        </span>
      </button>
      <button className={card} onClick={() => create("DOCUMENT")} disabled={pending} data-testid="quick-document">
        <span className="flex size-9 items-center justify-center rounded-md bg-muted text-foreground">
          <FileText className="size-4" />
        </span>
        <span>
          <span className="block text-[13px] font-semibold">New document</span>
          <span className="block text-[12px] text-muted-foreground">Notes, specs and docs with code, tables and screenshots.</span>
        </span>
      </button>
    </div>
  );
}
