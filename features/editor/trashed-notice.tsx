"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";

export function TrashedNotice({ id, title }: { id: string; title: string }) {
  const router = useRouter();
  return (
    <div className="flex h-dvh flex-col items-center justify-center gap-3 text-center">
      <Trash2 className="size-6 text-muted-foreground" />
      <h1 className="text-base font-semibold">“{title}” is in the trash</h1>
      <p className="text-[13px] text-muted-foreground">Restore it to keep editing.</p>
      <div className="mt-2 flex gap-2">
        <Button
          variant="primary"
          onClick={async () => {
            await api(`/api/items/${id}`, { method: "PATCH", json: { trashed: false } });
            router.refresh();
          }}
        >
          Restore
        </Button>
        <Button variant="ghost" asChild>
          <Link href="/trash">Go to trash</Link>
        </Button>
      </div>
    </div>
  );
}
