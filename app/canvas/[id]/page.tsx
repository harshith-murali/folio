import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { requirePageUser } from "@/lib/session";
import { db } from "@/lib/db";
import { emptyCanvas, type CanvasContent } from "@/lib/content";
import { CanvasEditorLoader } from "@/features/canvas/canvas-editor-loader";
import { TrashedNotice } from "@/features/editor/trashed-notice";

// The canvas zooms itself; letting the browser zoom the page as well makes a two-finger pinch
// zoom the whole interface (header and tool rail included) instead of the drawing.
export const viewport: Viewport = { width: "device-width", initialScale: 1, maximumScale: 1, userScalable: false };

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const user = await requirePageUser();
  const item = await db.item.findFirst({ where: { id, ownerId: user.id }, select: { title: true } });
  return { title: item?.title ?? "Canvas" };
}

export default async function CanvasPage({ params }: Props) {
  const user = await requirePageUser();
  const { id } = await params;
  const item = await db.item.findFirst({
    where: { id, ownerId: user.id, kind: "CANVAS" },
    include: { favorites: { where: { userId: user.id }, select: { userId: true } } },
  });
  if (!item) notFound();
  if (item.deletedAt) return <TrashedNotice id={item.id} title={item.title} />;
  const content = (item.content && (item.content as CanvasContent).type === "folio/canvas" ? item.content : emptyCanvas()) as CanvasContent;
  return (
    <CanvasEditorLoader
      item={{
        id: item.id,
        title: item.title,
        content,
        version: item.version,
        lastEditedAt: item.lastEditedAt.toISOString(),
        favorite: item.favorites.length > 0,
      }}
    />
  );
}
