"use client";
import * as React from "react";
import type { BinaryFileData } from "@excalidraw/excalidraw/types";
import { toast } from "sonner";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";
import { DIAGRAM_TEMPLATES, tablesToSkeleton } from "@/features/canvas/diagram-templates";

export function DiagramDialog({
  open,
  onOpenChange,
  onInsert,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onInsert: (skeleton: Record<string, unknown>[], files: BinaryFileData[]) => Promise<void>;
}) {
  const [selected, setSelected] = React.useState(DIAGRAM_TEMPLATES[0]);
  const [source, setSource] = React.useState(DIAGRAM_TEMPLATES[0].source);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function insert() {
    setBusy(true);
    setError(null);
    try {
      if (selected.language === "tables") {
        const sk = tablesToSkeleton(source);
        if (!sk.length) throw new Error("No tables found. Use lines like `users: id, email`.");
        await onInsert(sk, []);
      } else {
        const { parseMermaidToExcalidraw } = await import("@excalidraw/mermaid-to-excalidraw");
        const { elements, files } = await parseMermaidToExcalidraw(source, { themeVariables: { fontSize: "16px" } } as never);
        if (elements.length === 1 && elements[0].type === "image") {
          toast.message("Inserted as an image", { description: "This Mermaid diagram type can't be converted to editable shapes yet." });
        }
        await onInsert(elements as unknown as Record<string, unknown>[], Object.values(files ?? {}) as unknown as BinaryFileData[]);
      }
      onOpenChange(false);
    } catch (e) {
      setError((e as Error).message?.split("\n")[0] || "Could not parse the diagram");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title="Insert a technical diagram"
        description="Pick a template or write Mermaid. Diagrams become regular, editable shapes and connectors."
        className="max-w-3xl"
      >
        <div className="grid gap-4 md:grid-cols-[200px_1fr]">
          <ul className="space-y-0.5">
            {DIAGRAM_TEMPLATES.map((t) => (
              <li key={t.id}>
                <button
                  onClick={() => {
                    setSelected(t);
                    setSource(t.source);
                    setError(null);
                  }}
                  className={cn("w-full rounded-md px-2.5 py-2 text-left hover:bg-muted", selected.id === t.id && "bg-muted")}
                  data-template={t.id}
                >
                  <div className="text-[13px] font-medium">{t.name}</div>
                  <div className="text-[11px] text-muted-foreground">{t.description}</div>
                </button>
              </li>
            ))}
          </ul>
          <div className="flex min-w-0 flex-col gap-2">
            <div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              {selected.language === "mermaid" ? "Mermaid" : "Tables — `table: col, col` and `a.col -> b.col`"}
            </div>
            <textarea
              value={source}
              onChange={(e) => setSource(e.target.value)}
              spellCheck={false}
              data-testid="diagram-source"
              className="h-72 w-full resize-none rounded-md border border-input bg-surface-2 p-3 font-mono text-[12px] leading-relaxed focus-visible:border-ring focus-visible:outline-none"
            />
            {error ? <p className="text-[12px] text-danger">{error}</p> : null}
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button variant="primary" onClick={insert} disabled={busy} data-testid="diagram-insert">
                {busy ? <Spinner /> : null} Insert diagram
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
