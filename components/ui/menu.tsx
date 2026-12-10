"use client";
import * as React from "react";
import { DropdownMenu as M } from "radix-ui";
import { Check, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Non-modal by default: a modal dropdown that opens a Dialog from one of its items leaves
 * `pointer-events: none` stuck on <body> after the dialog closes (Radix focus-scope race).
 */
export function Menu(props: React.ComponentProps<typeof M.Root>) {
  return <M.Root modal={false} {...props} />;
}
export const MenuTrigger = M.Trigger;
export const MenuSub = M.Sub;
export const MenuGroup = M.Group;

const content =
  "z-50 min-w-44 rounded-md border border-border bg-surface p-1 text-[13px] shadow-pop";

export function MenuContent({ className, sideOffset = 4, ...props }: React.ComponentProps<typeof M.Content>) {
  return (
    <M.Portal>
      <M.Content sideOffset={sideOffset} className={cn(content, className)} {...props} />
    </M.Portal>
  );
}

const item =
  "relative flex h-8 cursor-default select-none items-center gap-2 rounded px-2 outline-none data-[highlighted]:bg-muted data-[disabled]:opacity-50 [&_svg]:size-[15px] [&_svg]:text-muted-foreground";

export function MenuItem({
  className,
  danger,
  shortcut,
  children,
  ...props
}: React.ComponentProps<typeof M.Item> & { danger?: boolean; shortcut?: string }) {
  return (
    <M.Item className={cn(item, danger && "text-danger [&_svg]:text-danger", className)} {...props}>
      {children}
      {shortcut ? <span className="ml-auto pl-4 text-[11px] text-muted-foreground">{shortcut}</span> : null}
    </M.Item>
  );
}

export function MenuCheckboxItem({ className, children, ...props }: React.ComponentProps<typeof M.CheckboxItem>) {
  return (
    <M.CheckboxItem className={cn(item, "pl-7", className)} {...props}>
      <M.ItemIndicator className="absolute left-2">
        <Check className="!text-foreground" />
      </M.ItemIndicator>
      {children}
    </M.CheckboxItem>
  );
}

export function MenuSubTrigger({ className, children, ...props }: React.ComponentProps<typeof M.SubTrigger>) {
  return (
    <M.SubTrigger className={cn(item, "data-[state=open]:bg-muted", className)} {...props}>
      {children}
      <ChevronRight className="ml-auto" />
    </M.SubTrigger>
  );
}

export function MenuSubContent({ className, ...props }: React.ComponentProps<typeof M.SubContent>) {
  return (
    <M.Portal>
      <M.SubContent className={cn(content, className)} {...props} />
    </M.Portal>
  );
}

export function MenuSeparator() {
  return <M.Separator className="-mx-1 my-1 h-px bg-border" />;
}

export function MenuLabel({ className, ...props }: React.ComponentProps<typeof M.Label>) {
  return <M.Label className={cn("px-2 py-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground", className)} {...props} />;
}
