import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { copyScreenshotToClipboard, paste, signUpAndVerify, uniqueEmail, waitSaved } from "./helpers";

const fetchJson = <T,>(page: Page, url: string) => page.evaluate((u) => fetch(u).then((r) => r.json()), url) as Promise<T>;

async function newItem(page: Page, kind: "canvas" | "document", title: string) {
  await page.goto("/home");
  await page.getByTestId(kind === "canvas" ? "quick-canvas" : "quick-document").click();
  await page.waitForURL(kind === "canvas" ? /\/canvas\// : /\/doc\//);
  if (kind === "canvas") {
    await page.waitForSelector(".excalidraw canvas.interactive");
    await page.getByTestId("item-title-input").fill(title);
  } else {
    await page.getByTestId("doc-title").fill(title);
  }
  await waitSaved(page);
  return page.url().split("/").pop()!;
}

/** Drops PNG files onto an element through a real DataTransfer, as the browser does for OS drags. */
async function dropImages(page: Page, selector: string, count: number, at?: { x: number; y: number }) {
  await page.evaluate(
    async ([selector, count, at]) => {
      const dt = new DataTransfer();
      for (let i = 0; i < (count as number); i++) {
        const c = document.createElement("canvas");
        c.width = 300;
        c.height = 200;
        const g = c.getContext("2d")!;
        g.fillStyle = ["#7c3aed", "#059669", "#dc2626"][i % 3];
        g.fillRect(0, 0, 300, 200);
        const blob = await new Promise<Blob>((r) => c.toBlob((b) => r(b!), "image/png"));
        dt.items.add(new File([blob], `drop-${i}.png`, { type: "image/png" }));
      }
      const el = document.querySelector(selector as string)!;
      const r = el.getBoundingClientRect();
      const p = (at as { x: number; y: number } | undefined) ?? { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      for (const type of ["dragenter", "dragover", "drop"]) {
        el.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt, clientX: p.x, clientY: p.y }));
      }
    },
    [selector, count, at] as const,
  );
}

test.describe.configure({ mode: "serial" });

test.describe("workspace", () => {
  let page: Page;
  test.beforeAll(async ({ browser }) => {
    page = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, permissions: ["clipboard-read", "clipboard-write"], acceptDownloads: true })).newPage();
    await signUpAndVerify(page, uniqueEmail("workspace"), "Grace Hopper");
  });

  test("new users see empty states", async () => {
    await expect(page.getByTestId("empty-state")).toBeVisible();
    for (const path of ["/canvases", "/documents", "/favorites", "/trash", "/shared"]) {
      await page.goto(path);
      await expect(page.getByTestId("empty-state")).toBeVisible();
    }
  });

  test("document: rich formatting, tables, code, checklists, drag & drop images, exports", async () => {
    const id = await newItem(page, "document", "Engineering handbook");
    const ed = page.getByTestId("doc-editor");
    await ed.click();
    await page.keyboard.type("## Setup");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Some ");
    await page.getByTestId("fmt-bold").click();
    await page.keyboard.type("bold");
    await page.getByTestId("fmt-bold").click();
    await page.keyboard.type(" text.");
    await page.keyboard.press("Enter");
    await page.keyboard.type("[] ship it");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Enter");
    await page.keyboard.type("/code");
    await expect(page.getByTestId("slash-menu")).toBeVisible();
    await page.keyboard.press("Enter");
    await page.keyboard.type("const answer = 42;");
    await page.getByRole("combobox", { name: "Code language" }).selectOption("typescript");
    await expect(page.locator("[data-testid=doc-editor] pre .hljs-keyword").first()).toHaveText("const");
    await page.locator("[data-testid=doc-editor] pre").click();
    await page.keyboard.press("End");
    await page.keyboard.press("ArrowDown");
    await page.getByTestId("fmt-table").click();
    await page.getByTestId("table-insert").click();
    await page.keyboard.type("Service");
    await page.keyboard.press("Tab");
    await page.keyboard.type("Owner");

    // Two images dropped at once, then one uploaded through the toolbar.
    await dropImages(page, "[data-testid=doc-editor]", 2);
    await expect(page.locator("[data-testid=doc-figure][data-attachment-id]")).toHaveCount(2, { timeout: 20_000 });
    await waitSaved(page);

    const saved = await fetchJson<{ content: { content: { type: string; attrs?: Record<string, unknown>; content?: { type: string }[] }[] } }>(page, `/api/items/${id}/content`);
    const types = saved.content.content.map((n) => n.type);
    for (const t of ["heading", "taskList", "codeBlock", "table", "image"]) expect(types).toContain(t);
    expect(saved.content.content.filter((n) => n.type === "image")).toHaveLength(2);
    expect(saved.content.content.find((n) => n.type === "codeBlock")).toBeTruthy();

    // Markdown and HTML exports embed the images.
    const [md] = await Promise.all([page.waitForEvent("download"), (async () => {
      await page.getByTestId("export-menu").click();
      await page.getByTestId("export-md").click();
    })()]);
    const mdText = await readFile((await md.path())!, "utf8");
    expect(mdText).toContain("# Engineering handbook");
    expect(mdText).toContain("## Setup");
    expect(mdText).toContain("**bold**");
    expect(mdText).toContain("- [ ] ship it");
    expect(mdText).toContain("```");
    expect(mdText).toMatch(/!\[[^\]]*\]\(data:image\/png;base64,/);
    expect(mdText).toContain("| Service | Owner |");

    const [html] = await Promise.all([page.waitForEvent("download"), (async () => {
      await page.getByTestId("export-menu").click();
      await page.getByTestId("export-html").click();
    })()]);
    const htmlText = await readFile((await html.path())!, "utf8");
    expect(htmlText).toContain("<h1 class=\"doc-title\">Engineering handbook</h1>");
    expect((htmlText.match(/src="data:image\/png;base64,/g) ?? []).length).toBe(2);
  });

  test("canvas: multi-image drop, diagram templates, exports and JSON round-trip", async () => {
    const id = await newItem(page, "canvas", "Platform architecture");
    await dropImages(page, "[data-testid=canvas-host]", 3, { x: 800, y: 450 });
    await expect
      .poll(async () => {
        const s = await fetchJson<{ content: { files: Record<string, unknown> } }>(page, `/api/items/${id}/content`);
        return Object.keys(s.content.files).length;
      }, { timeout: 30_000 })
      .toBe(3);
    await waitSaved(page);
    let scene = await fetchJson<{ content: { elements: { type: string }[]; files: Record<string, unknown> } }>(page, `/api/items/${id}/content`);
    expect(scene.content.elements.filter((e) => e.type === "image")).toHaveLength(3);
    expect(Object.keys(scene.content.files)).toHaveLength(3);

    await page.getByRole("button", { name: "Insert diagram" }).click();
    await page.locator("[data-template=architecture]").click();
    await page.getByTestId("diagram-insert").click();
    await waitSaved(page);
    await page.getByRole("button", { name: "Insert diagram" }).click();
    await page.locator("[data-template=database]").click();
    await page.getByTestId("diagram-insert").click();
    await waitSaved(page);
    scene = await fetchJson(page, `/api/items/${id}/content`);
    const count = (t: string) => scene.content.elements.filter((e) => e.type === t).length;
    expect(count("arrow")).toBeGreaterThan(10);
    expect(count("rectangle")).toBeGreaterThan(10);

    const download = async (label: string) => {
      const [d] = await Promise.all([page.waitForEvent("download"), (async () => {
        await page.getByTestId("export-menu").click();
        await page.getByRole("menuitem", { name: label }).click();
      })()]);
      return { name: d.suggestedFilename(), body: await readFile((await d.path())!) };
    };
    const png = await download("PNG image");
    expect(png.name).toBe("Platform architecture.png");
    expect(png.body.subarray(1, 4).toString()).toBe("PNG");
    const svg = await download("SVG vector");
    expect(svg.body.toString()).toContain("<svg");
    expect(svg.body.toString()).toContain("data:image/png;base64");
    const pdf = await download("PDF");
    expect(pdf.body.subarray(0, 4).toString()).toBe("%PDF");
    const json = await download("JSON (.excalidraw)");
    const parsed = JSON.parse(json.body.toString());
    expect(parsed.type).toBe("excalidraw");
    expect(Object.keys(parsed.files)).toHaveLength(3);

    // Import into a fresh canvas → images are re-uploaded to storage and persist.
    const id2 = await newItem(page, "canvas", "Imported copy");
    await page.locator('input[type=file][accept*=".excalidraw"]').setInputFiles({ name: "scene.excalidraw", mimeType: "application/json", buffer: json.body });
    await waitSaved(page);
    const imported = await fetchJson<{ content: { elements: unknown[]; files: Record<string, unknown> } }>(page, `/api/items/${id2}/content`);
    expect(imported.content.elements.length).toBe(scene.content.elements.length);
    expect(Object.keys(imported.content.files)).toHaveLength(3);
  });

  test("canvas: UML / architecture / device shape library", async () => {
    const id = await newItem(page, "canvas", "Library check");
    await page.getByTestId("open-shape-library").click();
    const panel = page.getByTestId("shape-library");
    await expect(panel).toBeVisible();
    for (const [cat, shape] of [["uml", "uml-class"], ["relations", "rel-inheritance"], ["hld", "hld-db"], ["devices", "dev-laptop"]] as const) {
      await panel.locator(`[data-category=${cat}]`).click();
      await expect(panel.locator(`[data-shape=${shape}] img`)).toBeVisible();
      await panel.locator(`[data-shape=${shape}]`).click();
    }
    await panel.getByTestId("shape-search").fill("load balancer");
    await expect(panel.locator("[data-shape]")).toHaveCount(1);
    await panel.locator("[data-shape=hld-lb]").dragTo(page.getByTestId("canvas-host"), { targetPosition: { x: 260, y: 260 } });
    await expect
      .poll(async () => {
        const s = await fetchJson<{ content: { elements: { groupIds?: string[]; type: string; endArrowhead?: string }[] } }>(page, `/api/items/${id}/content`);
        return new Set(s.content.elements.flatMap((e) => e.groupIds ?? [])).size;
      }, { timeout: 20_000 })
      .toBe(5);
    const scene = await fetchJson<{ content: { elements: { type: string; endArrowhead?: string; text?: string }[] } }>(page, `/api/items/${id}/content`);
    expect(scene.content.elements.some((e) => e.type === "arrow" && e.endArrowhead === "triangle_outline")).toBe(true);
    expect(scene.content.elements.some((e) => e.type === "text" && e.text === "ClassName")).toBe(true);
    expect(scene.content.elements.some((e) => e.type === "text" && e.text === "Load balancer")).toBe(true);
  });

  test("dashboard: rename, duplicate, favorite, folders, search, sort, trash, restore, delete", async () => {
    await page.goto("/documents");
    const card = (title: string) => page.getByTestId("item-card").filter({ hasText: title }).first();
    const act = async (title: string, action: string) => {
      await card(title).hover();
      await card(title).getByTestId("item-actions").click();
      await page.getByRole("menuitem", { name: action, exact: true }).click();
    };

    await act("Engineering handbook", "Rename");
    await page.getByRole("dialog").getByRole("textbox").fill("Team handbook");
    await page.getByRole("dialog").getByRole("button", { name: "Rename" }).click();
    await expect(card("Team handbook")).toBeVisible();

    await act("Team handbook", "Duplicate");
    await expect(card("Team handbook (copy)")).toBeVisible();

    await act("Team handbook", "Add to favorites");
    await page.goto("/favorites");
    await expect(page.getByTestId("item-card")).toHaveCount(1);
    await expect(card("Team handbook")).toBeVisible();

    // Folders
    await page.getByRole("button", { name: "New folder" }).click();
    await page.getByRole("dialog").getByRole("textbox").fill("Infra");
    await page.getByRole("dialog").getByRole("button", { name: "Create" }).click();
    await page.waitForURL(/\/folders\//);
    await page.goto("/documents");
    await card("Team handbook (copy)").hover();
    await card("Team handbook (copy)").getByTestId("item-actions").click();
    await page.getByRole("menuitem", { name: "Move to", exact: true }).click();
    await page.getByRole("menuitem", { name: "Infra", exact: true }).click();
    await page.getByRole("link", { name: /^Infra\b/ }).click();
    await expect(page.getByTestId("page-title")).toHaveText("Infra");
    await expect(card("Team handbook (copy)")).toBeVisible();

    // Search (title and body text)
    await page.goto("/search");
    await page.getByTestId("search-input").fill("handbook");
    await expect(page.getByTestId("item-card")).toHaveCount(2);
    await page.getByTestId("search-input").fill("Platform");
    await expect(page.getByTestId("item-card")).toHaveCount(1);

    // Sort by name (list view)
    await page.goto("/canvases?sort=name&order=asc");
    await page.getByRole("button", { name: "List view" }).click();
    const names = await page.locator("[data-testid=item-row] td:first-child").allTextContents();
    expect(names.map((n) => n.trim())).toEqual([...names.map((n) => n.trim())].sort((a, b) => a.localeCompare(b)));
    await page.getByRole("button", { name: "Grid view" }).click();

    // Trash, restore, delete forever
    await page.goto("/documents");
    await act("Team handbook (copy)", "Move to trash");
    await expect(card("Team handbook (copy)")).toHaveCount(0);
    await page.goto("/trash");
    await expect(card("Team handbook (copy)")).toBeVisible();
    await act("Team handbook (copy)", "Restore");
    await page.goto("/documents");
    await expect(card("Team handbook (copy)")).toBeVisible();
    await act("Team handbook (copy)", "Move to trash");
    await page.goto("/trash");
    await act("Team handbook (copy)", "Delete forever");
    await expect(page.getByTestId("empty-state")).toBeVisible();
  });

  test("version history: snapshot and restore", async () => {
    const id = await newItem(page, "document", "Versioned");
    await page.getByTestId("doc-editor").click();
    await page.keyboard.type("Version one.");
    await waitSaved(page);
    await page.getByRole("button", { name: "More actions" }).click();
    await page.getByRole("menuitem", { name: "Version history" }).click();
    await page.getByRole("button", { name: "Save current version" }).click();
    await page.keyboard.press("Escape");
    await page.getByTestId("doc-editor").click();
    await page.keyboard.press("Control+End");
    await page.keyboard.type(" Version two.");
    await waitSaved(page);
    await page.getByRole("button", { name: "More actions" }).click();
    await page.getByRole("menuitem", { name: "Version history" }).click();
    await page.getByText("Saved manually").first().locator("xpath=../..").getByRole("button", { name: "Restore" }).click();
    await page.waitForLoadState("load");
    await expect(page.getByTestId("doc-editor")).toHaveText("Version one.");
    const data = await fetchJson<{ content: unknown }>(page, `/api/items/${id}/content`);
    expect(JSON.stringify(data.content)).not.toContain("Version two");
  });

  test("conflicting edits from two tabs are detected, not silently overwritten", async ({ browser }) => {
    const id = await newItem(page, "document", "Conflict test");
    const second = await page.context().newPage();
    await second.goto(`/doc/${id}`);
    await second.getByTestId("doc-editor").click();
    await second.keyboard.type("Edited in tab B.");
    await waitSaved(second);
    await page.getByTestId("doc-editor").click();
    await page.keyboard.type("Edited in tab A.");
    await expect(page.getByTestId("save-status")).toHaveAttribute("data-status", "conflict");
    await page.getByRole("button", { name: "Keep mine" }).click();
    await waitSaved(page);
    const data = await fetchJson<{ content: unknown }>(page, `/api/items/${id}/content`);
    expect(JSON.stringify(data.content)).toContain("Edited in tab A.");
    await second.close();
    void browser;
  });

  test("shared document images load for anonymous viewers", async ({ browser }) => {
    const id = await newItem(page, "document", "Public doc");
    await page.getByTestId("doc-editor").click();
    await page.keyboard.type("Intro.");
    await copyScreenshotToClipboard(page, "PUBLIC");
    await paste(page);
    await expect(page.locator("[data-testid=doc-figure][data-attachment-id]")).toHaveCount(1);
    await waitSaved(page);
    await page.getByTestId("share-button").click();
    await page.getByTestId("share-toggle").click();
    const url = await page.getByTestId("share-url").inputValue();
    const anon = await (await browser.newContext()).newPage();
    await anon.goto(url);
    const img = anon.locator("[data-testid=shared-doc] img");
    await expect(img).toBeVisible();
    expect(await img.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(640);
    expect(await anon.locator("[data-testid=shared-doc]").getAttribute("contenteditable")).toBe("false");
    // Trashing the item immediately disables the public link.
    await page.keyboard.press("Escape");
    await page.request.patch(`/api/items/${id}`, { data: { trashed: true } });
    await anon.reload();
    await expect(anon.getByTestId("share-unavailable")).toBeVisible();
  });
});
