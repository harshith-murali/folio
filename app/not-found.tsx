import Link from "next/link";
import { Logo } from "@/components/ui/logo";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-3 px-6 text-center" data-testid="not-found">
      <span className="text-[12px] font-medium tabular-nums text-muted-foreground">404</span>
      <h1 className="text-base font-semibold">Nothing here</h1>
      <p className="max-w-sm text-[13px] text-muted-foreground">This page doesn&apos;t exist, or you don&apos;t have access to it.</p>
      <Link href="/home" className="mt-4 text-[13px] font-medium text-accent hover:underline">
        Back to your workspace
      </Link>
      <Link href="/" className="mt-8 text-muted-foreground">
        <Logo className="text-[13px]" />
      </Link>
    </div>
  );
}
