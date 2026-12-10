"use client";
import * as React from "react";
import { toast } from "sonner";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function PromptDialog({
  open,
  onOpenChange,
  title,
  label,
  initial,
  confirm,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  label: string;
  initial: string;
  confirm: string;
  onSubmit: (value: string) => Promise<void> | void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={title}>
        {open ? <PromptForm key={initial} label={label} initial={initial} confirm={confirm} onSubmit={onSubmit} onOpenChange={onOpenChange} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function PromptForm({
  label,
  initial,
  confirm,
  onSubmit,
  onOpenChange,
}: {
  label: string;
  initial: string;
  confirm: string;
  onSubmit: (value: string) => Promise<void> | void;
  onOpenChange: (o: boolean) => void;
}) {
  const [value, setValue] = React.useState(initial);
  const [pending, setPending] = React.useState(false);
  return (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setPending(true);
            try {
              await onSubmit(value);
              onOpenChange(false);
            } catch (err) {
              toast.error((err as Error).message || "Something went wrong");
            } finally {
              setPending(false);
            }
          }}
          className="space-y-4"
        >
          <label className="block space-y-1.5">
            <span className="text-[13px] font-medium">{label}</span>
            <Input value={value} onChange={(e) => setValue(e.target.value)} autoFocus onFocus={(e) => e.currentTarget.select()} maxLength={200} />
          </label>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={pending}>
              {confirm}
            </Button>
          </div>
        </form>
  );
}
