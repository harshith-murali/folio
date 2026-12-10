import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requirePageUser } from "@/lib/session";
import { db } from "@/lib/db";
import { emptyDocument, type DocumentContent } from "@/lib/content";
import { DocumentEditorLoader } from "@/features/documents/document-editor-loader";
import { TrashedNotice } from "@/features/editor/trashed-notice";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const user = await requirePageUser();
  const item = await db.item.findFirst({ where: { id, ownerId: user.id }, select: { title: true } });
  return { title: item?.title ?? "Document" };
}

export default async function DocPage({ params }: Props) {
  const user = await requirePageUser();
  const { id } = await params;
  const item = await db.item.findFirst({
    where: { id, ownerId: user.id, kind: "DOCUMENT" },
    include: { favorites: { where: { userId: user.id }, select: { userId: true } } },
  });
  if (!item) notFound();
  if (item.deletedAt) return <TrashedNotice id={item.id} title={item.title} />;
  const content = ((item.content as DocumentContent)?.type === "doc" ? item.content : emptyDocument()) as DocumentContent;
  return (
    <DocumentEditorLoader
      item={{ id: item.id, title: item.title, content, version: item.version, lastEditedAt: item.lastEditedAt.toISOString(), favorite: item.favorites.length > 0 }}
    />
  );
}
