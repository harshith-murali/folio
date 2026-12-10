import Link from "next/link";
import { Eye } from "lucide-react";
import { Logo } from "@/components/ui/logo";
import type { ShareMeta } from "@/features/sharing/shared-viewers";

export function ShareHeader({ meta, children }: { meta: ShareMeta; children?: React.ReactNode }) {
  return (
    <header className="no-print flex h-12 shrink-0 items-center gap-3 border-b border-border bg-surface px-4">
      <Link href="/" aria-label="Folio" className="text-foreground">
        <Logo withWord={false} />
      </Link>
      <div className="min-w-0">
        <div className="truncate text-[13px] font-medium" data-testid="share-title">
          {meta.title}
        </div>
        <div className="truncate text-[11px] text-muted-foreground">
          Shared by {meta.owner} · updated {new Date(meta.lastEditedAt).toLocaleDateString()}
        </div>
      </div>
      <span className="ml-2 inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5 text-[11px] text-muted-foreground" data-testid="view-only-badge">
        <Eye className="size-3" /> View only
      </span>
      <div className="ml-auto flex items-center gap-2">{children}</div>
    </header>
  );
}
