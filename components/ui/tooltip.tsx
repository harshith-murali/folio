"use client";
import * as React from "react";
import { Tooltip as T } from "radix-ui";

export function Tip({
  label,
  shortcut,
  side = "bottom",
  children,
}: {
  label: string;
  shortcut?: string;
  side?: "top" | "bottom" | "left" | "right";
  children: React.ReactNode;
}) {
  return (
    <T.Root>
      <T.Trigger asChild>{children}</T.Trigger>
      <T.Portal>
        <T.Content
          side={side}
          sideOffset={6}
          className="z-[60] flex items-center gap-2 rounded bg-primary px-2 py-1 text-[12px] text-primary-foreground"
        >
          {label}
          {shortcut ? <span className="opacity-60">{shortcut}</span> : null}
        </T.Content>
      </T.Portal>
    </T.Root>
  );
}
