"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";

export function EmptyTrashButton({ count }: { count: number }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        Empty trash
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent title="Empty trash?" description={`${count} item${count === 1 ? "" : "s"} will be deleted permanently. This can't be undone.`}>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={async () => {
                await api("/api/trash", { method: "DELETE" });
                setOpen(false);
                toast.success("Trash emptied");
                router.refresh();
              }}
            >
              Delete forever
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
