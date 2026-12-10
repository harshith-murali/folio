import { cn } from "@/lib/utils";

/** Folio mark: a folded sheet over a canvas grid. */
export function Logo({ className, withWord = true }: { className?: string; withWord?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2 font-semibold tracking-tight", className)}>
      <svg viewBox="0 0 24 24" className="size-5" aria-hidden>
        <rect x="2.5" y="2.5" width="19" height="19" rx="4.5" fill="currentColor" />
        <path d="M8 7.5h8M8 12h5" stroke="var(--background)" strokeWidth="2" strokeLinecap="round" />
        <path d="M14.5 16.5 17 14v2.5z" fill="var(--background)" />
      </svg>
      {withWord ? <span className="text-[15px]">Folio</span> : null}
    </span>
  );
}
