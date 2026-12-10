import type { DocNode } from "@/lib/content";

/** Fetches every referenced attachment as a data URL so exports are self-contained. */
export async function loadImageDataUrls(doc: DocNode, resolveSrc: (id: string) => string) {
  const ids = new Set<string>();
  const walk = (n: DocNode) => {
    if (n.type === "image" && typeof n.attrs?.attachmentId === "string") ids.add(n.attrs.attachmentId);
    n.content?.forEach(walk);
  };
  walk(doc);
  const map = new Map<string, string>();
  await Promise.all(
    [...ids].map(async (id) => {
      try {
        const blob = await (await fetch(resolveSrc(id))).blob();
        map.set(
          id,
          await new Promise<string>((res, rej) => {
            const r = new FileReader();
            r.onload = () => res(r.result as string);
            r.onerror = () => rej(r.error);
            r.readAsDataURL(blob);
          }),
        );
      } catch {
        /* leave the original URL */
      }
    }),
  );
  return map;
}

const escapeMd = (s: string) => s.replace(/([\\`*_[\]<>|])/g, "\\$1");

function inline(nodes: DocNode[] | undefined): string {
  if (!nodes) return "";
  return nodes
    .map((n) => {
      if (n.type === "hardBreak") return "  \n";
      if (n.type !== "text") return "";
      let t = n.text ?? "";
      const marks = n.marks ?? [];
      const has = (m: string) => marks.some((x) => x.type === m);
      if (has("code")) return "`" + t.replace(/`/g, "\\`") + "`";
      t = escapeMd(t);
      if (has("bold")) t = `**${t}**`;
      if (has("italic")) t = `_${t}_`;
      if (has("strike")) t = `~~${t}~~`;
      if (has("underline")) t = `<u>${t}</u>`;
      const link = marks.find((m) => m.type === "link");
      if (link) t = `[${t}](${String(link.attrs?.href ?? "")})`;
      return t;
    })
    .join("");
}

/** Serializes Tiptap JSON to GitHub-flavored Markdown. */
export function toMarkdown(doc: DocNode, imageSrc: (id: string) => string): string {
  const block = (n: DocNode, indent = ""): string => {
    switch (n.type) {
      case "doc":
        return (n.content ?? []).map((c) => block(c)).filter((s) => s !== null).join("\n\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
      case "paragraph":
        return indent + inline(n.content);
      case "heading":
        return `${"#".repeat(Number(n.attrs?.level ?? 1))} ${inline(n.content)}`;
      case "blockquote":
        return (n.content ?? []).map((c) => block(c)).join("\n\n").split("\n").map((l) => `> ${l}`.trimEnd()).join("\n");
      case "codeBlock": {
        const lang = (n.attrs?.language as string) || "";
        const code = (n.content ?? []).map((c) => c.text ?? "").join("");
        return "```" + (lang === "plaintext" ? "" : lang) + "\n" + code + "\n```";
      }
      case "horizontalRule":
        return "---";
      case "bulletList":
      case "orderedList":
      case "taskList":
        return (n.content ?? [])
          .map((li, i) => {
            const marker =
              n.type === "orderedList" ? `${Number(n.attrs?.start ?? 1) + i}.` : n.type === "taskList" ? `- [${li.attrs?.checked ? "x" : " "}]` : "-";
            const pad = " ".repeat(marker.length + 1);
            const inner = (li.content ?? []).map((c) => block(c)).join("\n");
            const lines = inner.split("\n");
            return `${marker} ${lines[0]}` + (lines.length > 1 ? "\n" + lines.slice(1).map((l) => (l ? pad + l : l)).join("\n") : "");
          })
          .join("\n");
      case "image": {
        const id = n.attrs?.attachmentId as string | undefined;
        if (!id) return "";
        const alt = String(n.attrs?.alt ?? "").replace(/[[\]]/g, "");
        const cap = String(n.attrs?.caption ?? "");
        return `![${alt}](${imageSrc(id)})` + (cap ? `\n\n_${escapeMd(cap)}_` : "");
      }
      case "table": {
        const rows = (n.content ?? []).map((r) =>
          (r.content ?? []).map((cell) => (cell.content ?? []).map((p) => inline(p.content)).join(" ").replace(/\|/g, "\\|").replace(/\n/g, " ")),
        );
        if (!rows.length) return "";
        const cols = Math.max(...rows.map((r) => r.length));
        const fill = (r: string[]) => [...r, ...Array(cols - r.length).fill("")];
        const [head, ...body] = rows;
        return [
          `| ${fill(head).join(" | ")} |`,
          `| ${Array(cols).fill("---").join(" | ")} |`,
          ...body.map((r) => `| ${fill(r).join(" | ")} |`),
        ].join("\n");
      }
      default:
        return inline(n.content);
    }
  };
  return block(doc);
}

export function standaloneHtml(title: string, bodyHtml: string) {
  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<style>
body{font:16px/1.7 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#18181b;max-width:760px;margin:48px auto;padding:0 24px}
h1,h2,h3{line-height:1.3;letter-spacing:-.01em}h1.doc-title{font-size:2.2rem;margin-bottom:1.5rem}
a{color:#2563eb}code{font-family:ui-monospace,SFMono-Regular,monospace;font-size:.88em;background:#f4f4f5;border:1px solid #e4e4e7;border-radius:4px;padding:.1em .35em}
pre{background:#1c1c21;color:#ececf1;border-radius:8px;padding:1em 1.2em;overflow:auto}pre code{background:none;border:0;padding:0;color:inherit}
blockquote{border-left:3px solid #d4d4d8;margin-left:0;padding-left:1em;color:#52525b}
table{border-collapse:collapse;width:100%}th,td{border:1px solid #d4d4d8;padding:.4em .6em;text-align:left;vertical-align:top}th{background:#f4f4f5}td p,th p{margin:0}
ul[data-type=taskList]{list-style:none;padding-left:.2em}ul[data-type=taskList] li{display:flex;gap:.5em}ul[data-type=taskList] li>label{margin-top:.15em}
figure{margin:1.5em 0;display:flex;flex-direction:column;align-items:center}figure[data-align=left]{align-items:flex-start}figure[data-align=right]{align-items:flex-end}
figure img{max-width:100%;height:auto;border-radius:6px}figcaption{font-size:.85rem;color:#71717a;margin-top:.5em}hr{border:0;border-top:1px solid #e4e4e7;margin:2em 0}
</style></head><body><h1 class="doc-title">${esc(title)}</h1>
${bodyHtml}
</body></html>`;
}
