"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";

export function SearchBox({ initial }: { initial: string }) {
  const router = useRouter();
  const [q, setQ] = React.useState(initial);
  React.useEffect(() => {
    const t = setTimeout(() => {
      if (q.trim() !== initial) router.replace(`/search?q=${encodeURIComponent(q.trim())}`);
    }, 250);
    return () => clearTimeout(t);
  }, [q, initial, router]);
  return (
    <div className="relative">
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <input
        autoFocus
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search by title or content…"
        data-testid="search-input"
        className="h-11 w-full rounded-lg border border-input bg-surface pl-10 pr-3 text-sm focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/20"
      />
    </div>
  );
}
