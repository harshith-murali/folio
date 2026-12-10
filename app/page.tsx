import Link from "next/link";
import { redirect } from "next/navigation";
import { FileText, Image as ImageIcon, Link2, PenTool } from "lucide-react";
import { getCurrentUser } from "@/lib/session";
import { Logo } from "@/components/ui/logo";
import { Button } from "@/components/ui/button";

export default async function Landing() {
  if (await getCurrentUser()) redirect("/home");
  const features = [
    { icon: PenTool, title: "Infinite canvas", body: "Freehand sketches, shapes, connectors, flowcharts and architecture diagrams." },
    { icon: FileText, title: "Documents", body: "Headings, checklists, tables, syntax-highlighted code and slash commands." },
    { icon: ImageIcon, title: "Screenshots anywhere", body: "Paste with ⌘V, drag and drop, resize — in canvases and documents alike." },
    { icon: Link2, title: "Private by default", body: "Share a view-only link when you want to, revoke it whenever you like." },
  ];
  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex h-16 max-w-5xl items-center justify-between px-6">
        <Logo />
        <div className="flex gap-2">
          <Button variant="ghost" asChild>
            <Link href="/sign-in">Sign in</Link>
          </Button>
          <Button variant="primary" asChild>
            <Link href="/sign-up">Get started</Link>
          </Button>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-6 pb-24 pt-20">
        <h1 className="max-w-2xl text-4xl font-semibold leading-[1.1] tracking-tight sm:text-5xl">
          Think in diagrams.
          <br />
          <span className="text-muted-foreground">Write it down next to them.</span>
        </h1>
        <p className="mt-5 max-w-xl text-[15px] leading-relaxed text-muted-foreground">
          Folio is a personal visual workspace: an infinite whiteboard for sketches and system diagrams, and a calm editor for the
          documentation that goes with them.
        </p>
        <div className="mt-8 flex gap-2">
          <Button variant="primary" size="lg" asChild>
            <Link href="/sign-up">Create your workspace</Link>
          </Button>
        </div>
        <div className="mt-20 grid gap-px overflow-hidden rounded-lg border border-border bg-border sm:grid-cols-2">
          {features.map((f) => (
            <div key={f.title} className="bg-surface p-6">
              <f.icon className="size-5 text-muted-foreground" />
              <h3 className="mt-3 text-sm font-semibold">{f.title}</h3>
              <p className="mt-1 text-[13px] text-muted-foreground">{f.body}</p>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
