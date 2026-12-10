import type { Metadata } from "next";
import { resolveShareToken } from "@/services/sharing";
import { emptyCanvas, emptyDocument, type CanvasContent, type DocumentContent } from "@/lib/content";
import { SharedCanvasLoader, SharedDocumentLoader } from "@/features/sharing/shared-viewers";
import { ShareUnavailable } from "@/features/sharing/share-unavailable";

type Props = { params: Promise<{ token: string }> };

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { token } = await params;
  const link = await resolveShareToken(token);
  return { title: link ? link.item.title : "Link unavailable", robots: { index: false, follow: false } };
}

/** Public, view-only page. Access is decided on the server from the token on every request. */
export default async function SharePage({ params }: Props) {
  const { token } = await params;
  const link = await resolveShareToken(token);
  if (!link) return <ShareUnavailable />;
  const { item } = link;
  const meta = { title: item.title, owner: item.owner.name, lastEditedAt: item.lastEditedAt.toISOString() };
  if (item.kind === "CANVAS") {
    const content = ((item.content as CanvasContent)?.type === "folio/canvas" ? item.content : emptyCanvas()) as CanvasContent;
    return <SharedCanvasLoader token={token} content={content} meta={meta} />;
  }
  const content = ((item.content as DocumentContent)?.type === "doc" ? item.content : emptyDocument()) as DocumentContent;
  return <SharedDocumentLoader token={token} content={content} meta={meta} />;
}
