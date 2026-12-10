"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { FileText, PenTool, Plus } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@/components/ui/menu";

export function useCreateItem() {
  const router = useRouter();
  const [pending, setPending] = React.useState(false);
  const create = React.useCallback(
    async (kind: "CANVAS" | "DOCUMENT", folderId?: string) => {
      setPending(true);
      try {
        const item = await api<{ id: string }>("/api/items", { method: "POST", json: { kind, folderId } });
        router.push(kind === "CANVAS" ? `/canvas/${item.id}` : `/doc/${item.id}`);
      } catch (e) {
        toast.error((e as Error).message);
        setPending(false);
      }
    },
    [router],
  );
  return { create, pending };
}

export function CreateMenu({ folderId }: { folderId?: string }) {
  const { create, pending } = useCreateItem();
  return (
    <Menu>
      <MenuTrigger asChild>
        <Button variant="primary" className="w-full justify-start" disabled={pending} data-testid="new-button">
          <Plus /> New
        </Button>
      </MenuTrigger>
      <MenuContent align="start" className="w-56">
        <MenuItem onSelect={() => create("CANVAS", folderId)} shortcut="C">
          <PenTool /> Canvas
        </MenuItem>
        <MenuItem onSelect={() => create("DOCUMENT", folderId)} shortcut="D">
          <FileText /> Document
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}
