import Link from "next/link";
import { Link2Off } from "lucide-react";
import { Logo } from "@/components/ui/logo";

export function ShareUnavailable() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-3 px-6 text-center" data-testid="share-unavailable">
      <Link2Off className="size-6 text-muted-foreground" />
      <h1 className="text-base font-semibold">This link isn&apos;t available</h1>
      <p className="max-w-sm text-[13px] text-muted-foreground">
        The owner may have turned off sharing, revoked the link, or moved the item to the trash.
      </p>
      <Link href="/" className="mt-6 text-muted-foreground hover:text-foreground">
        <Logo className="text-[13px]" />
      </Link>
    </div>
  );
}
