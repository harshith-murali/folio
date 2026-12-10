import { describe, expect, it } from "vitest";
import { emptyCanvas, extractAttachmentIds, extractExcerpt, parseContent, sanitizeDocument } from "@/lib/content";

describe("canvas content", () => {
  const scene = {
    ...emptyCanvas(),
    elements: [
      { id: "a", type: "image", fileId: "f1", isDeleted: false },
      { id: "b", type: "image", fileId: "f2", isDeleted: true },
      { id: "c", type: "text", text: "Load balancer", isDeleted: false },
    ],
    files: { f1: { attachmentId: "att1", mimeType: "image/png" }, f2: { attachmentId: "att2", mimeType: "image/png" } },
  };
  it("validates", () => expect(() => parseContent("CANVAS", scene)).not.toThrow());
  it("rejects malformed scenes", () => expect(() => parseContent("CANVAS", { type: "nope" })).toThrow());
  it("only references images still on the canvas", () => expect(extractAttachmentIds("CANVAS", scene)).toEqual(["att1"]));
  it("builds an excerpt from text elements", () => expect(extractExcerpt("CANVAS", scene)).toBe("Load balancer"));
});

describe("document content", () => {
  const doc = {
    type: "doc",
    content: [
      { type: "heading", attrs: { level: 1 }, content: [{ type: "text", text: "Title" }] },
      { type: "paragraph", content: [{ type: "text", text: "Before" }] },
      { type: "image", attrs: { attachmentId: "att9", width: 320, align: "center" } },
      { type: "image", attrs: { attachmentId: null, uploadId: "pending" } },
      { type: "paragraph", content: [{ type: "text", text: "After" }] },
    ],
  };
  it("extracts image references in order", () => expect(extractAttachmentIds("DOCUMENT", doc)).toEqual(["att9"]));
  it("strips unfinished uploads but keeps positions of stored images", () => {
    const clean = sanitizeDocument(doc as never);
    expect(clean.content!.map((n) => n.type)).toEqual(["heading", "paragraph", "image", "paragraph"]);
    expect(clean.content![2].attrs).toMatchObject({ attachmentId: "att9", width: 320 });
  });
  it("excerpt joins block text", () => expect(extractExcerpt("DOCUMENT", doc)).toBe("Title · Before · After"));
});
