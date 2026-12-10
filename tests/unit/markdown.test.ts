import { describe, expect, it } from "vitest";
import { toMarkdown } from "@/features/documents/export";

const t = (text: string, marks: string[] = []) => ({ type: "text", text, marks: marks.map((type) => ({ type })) });

describe("toMarkdown", () => {
  it("serializes headings, marks, lists, tasks, code, images and tables", () => {
    const md = toMarkdown(
      {
        type: "doc",
        content: [
          { type: "heading", attrs: { level: 2 }, content: [t("Setup")] },
          { type: "paragraph", content: [t("Run "), t("npm i", ["code"]), t(" then "), t("ship", ["bold"])] },
          { type: "bulletList", content: [{ type: "listItem", content: [{ type: "paragraph", content: [t("one")] }] }] },
          { type: "taskList", content: [{ type: "taskItem", attrs: { checked: true }, content: [{ type: "paragraph", content: [t("done")] }] }] },
          { type: "codeBlock", attrs: { language: "ts" }, content: [t("const a = 1;")] },
          { type: "image", attrs: { attachmentId: "x1", alt: "Diagram", caption: "Figure 1" } },
          {
            type: "table",
            content: [
              { type: "tableRow", content: [{ type: "tableHeader", content: [{ type: "paragraph", content: [t("A")] }] }, { type: "tableHeader", content: [{ type: "paragraph", content: [t("B")] }] }] },
              { type: "tableRow", content: [{ type: "tableCell", content: [{ type: "paragraph", content: [t("1")] }] }, { type: "tableCell", content: [{ type: "paragraph", content: [t("2")] }] }] },
            ],
          },
        ],
      },
      (id) => `https://img/${id}`,
    );
    expect(md).toContain("## Setup");
    expect(md).toContain("Run `npm i` then **ship**");
    expect(md).toContain("- one");
    expect(md).toContain("- [x] done");
    expect(md).toContain("```ts\nconst a = 1;\n```");
    expect(md).toContain("![Diagram](https://img/x1)\n\n_Figure 1_");
    expect(md).toContain("| A | B |\n| --- | --- |\n| 1 | 2 |");
  });
});
