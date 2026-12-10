import { expect, test, type Page } from "@playwright/test";
import { PASSWORD, copyScreenshotToClipboard, paste, signIn, signUpAndVerify, uniqueEmail, waitSaved } from "./helpers";

/**
 * The 22-step minimum acceptance workflow from the product brief, in order.
 */

type Scene = {
  content: {
    elements: { id: string; type: string; x: number; y: number; width: number; height: number; fileId?: string; text?: string }[];
    appState: { scrollX: number; scrollY: number; zoom: { value: number } };
    files: Record<string, { attachmentId: string }>;
  };
  version: number;
};

const fetchJson = <T,>(page: Page, url: string) => page.evaluate((u) => fetch(u).then((r) => r.json()), url) as Promise<T>;

async function toViewport(page: Page, id: string, sx: number, sy: number) {
  const host = (await page.locator("[data-testid=canvas-host]").boundingBox())!;
  const scene = await fetchJson<Scene>(page, `/api/items/${id}/content`);
  const { scrollX, scrollY, zoom } = scene.content.appState;
  return { x: host.x + (sx + scrollX) * zoom.value, y: host.y + (sy + scrollY) * zoom.value };
}

/** Samples the rendered canvas pixel at a viewport point. */
async function pixelAt(page: Page, x: number, y: number) {
  return page.evaluate(
    ([x, y]) => {
      const c = document.querySelector("canvas.excalidraw__canvas.static") as HTMLCanvasElement;
      const r = c.getBoundingClientRect();
      const s = c.width / r.width;
      const d = c.getContext("2d")!.getImageData(Math.round((x - r.left) * s), Math.round((y - r.top) * s), 1, 1).data;
      return [d[0], d[1], d[2]];
    },
    [x, y],
  );
}
const isDark = ([r, g, b]: number[]) => r < 60 && g < 70 && b < 90;

test("minimum acceptance workflow", async ({ page, browser }) => {
  const email = uniqueEmail("accept");

  // 1. Register with email + password (and verify the email).
  await signUpAndVerify(page, email, "Ada Lovelace");

  // 2. Sign in (sign out first to prove a fresh login works).
  await page.getByTestId("user-menu").click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await page.waitForURL(/sign-in/);
  await signIn(page, email);

  // 3. Create a canvas.
  await page.getByTestId("quick-canvas").click();
  await page.waitForURL(/\/canvas\//);
  const canvasId = page.url().split("/canvas/")[1];
  await page.waitForSelector(".excalidraw canvas.interactive");
  await page.waitForTimeout(800);

  // 4. Draw a diagram with multiple elements.
  const drag = async (tool: string, x1: number, y1: number, x2: number, y2: number) => {
    await page.click(`[data-tool=${tool}]`);
    await page.mouse.move(x1, y1);
    await page.mouse.down();
    await page.mouse.move(x2, y2, { steps: 8 });
    await page.mouse.up();
  };
  // (Keep clear of the property panel Excalidraw shows at the top-left while a tool is active.)
  await drag("rectangle", 420, 180, 580, 280);
  await drag("diamond", 740, 170, 860, 290);
  await drag("arrow", 585, 230, 735, 230);
  await page.click("[data-tool=text]");
  await page.mouse.click(440, 330);
  await page.waitForTimeout(300);
  await page.keyboard.type("API server");
  await page.keyboard.press("Escape");
  await waitSaved(page);
  const drawn = await fetchJson<Scene>(page, `/api/items/${canvasId}/content`);
  expect(drawn.content.elements.map((e) => e.type).sort()).toEqual(["arrow", "diamond", "rectangle", "text"]);

  // 5. Paste a screenshot with Cmd/Ctrl+V.
  await page.click("[data-tool=selection]");
  await page.mouse.click(1000, 650);
  await copyScreenshotToClipboard(page, "SCREENSHOT", 640, 360);
  await paste(page);
  await expect(page.getByTestId("save-status")).toHaveAttribute("data-status", /uploading|saving|dirty|saved/);
  await waitSaved(page);
  let scene = await fetchJson<Scene>(page, `/api/items/${canvasId}/content`);
  const img = scene.content.elements.find((e) => e.type === "image")!;
  expect(img).toBeTruthy();
  expect(scene.content.files[img.fileId!]?.attachmentId).toBeTruthy();
  const ratio = img.width / img.height;

  // 6. Move and resize the screenshot.
  const center = await toViewport(page, canvasId, img.x + img.width / 2, img.y + img.height / 2);
  await page.mouse.click(center.x, center.y);
  await page.mouse.move(center.x, center.y);
  await page.mouse.down();
  await page.mouse.move(center.x - 120, center.y - 60, { steps: 10 });
  await page.mouse.up();
  await waitSaved(page);
  scene = await fetchJson<Scene>(page, `/api/items/${canvasId}/content`);
  const moved = scene.content.elements.find((e) => e.type === "image")!;
  expect(Math.round(moved.x - img.x)).toBeLessThan(-80);
  const corner = await toViewport(page, canvasId, moved.x + moved.width, moved.y + moved.height);
  await page.mouse.move(corner.x + 3, corner.y + 3);
  await page.mouse.down();
  await page.mouse.move(corner.x - 200, corner.y - 100, { steps: 12 });
  await page.mouse.up();

  // 7. Automatically saved.
  await waitSaved(page);
  scene = await fetchJson<Scene>(page, `/api/items/${canvasId}/content`);
  const resized = scene.content.elements.find((e) => e.type === "image")!;
  expect(resized.width).toBeLessThan(moved.width - 100);
  expect(Math.abs(resized.width / resized.height - ratio)).toBeLessThan(0.02);
  const elementCount = scene.content.elements.length;

  // 8. Refresh the browser.
  await page.reload();
  await page.waitForSelector(".excalidraw canvas.interactive");

  // 9. Drawing and screenshot are intact (same data, image actually rendered).
  await expect(page.getByText("Loading images…")).toHaveCount(0, { timeout: 20_000 });
  await page.waitForTimeout(1000);
  const after = await fetchJson<Scene>(page, `/api/items/${canvasId}/content`);
  expect(after.content.elements).toHaveLength(elementCount);
  const kept = after.content.elements.find((e) => e.type === "image")!;
  expect([kept.x, kept.y, kept.width, kept.height].map(Math.round)).toEqual([resized.x, resized.y, resized.width, resized.height].map(Math.round));
  expect(after.content.elements.find((e) => e.type === "text")?.text).toBe("API server");
  const imgCenter = await toViewport(page, canvasId, kept.x + kept.width / 2, kept.y + kept.height / 4);
  expect(isDark(await pixelAt(page, imgCenter.x, imgCenter.y))).toBe(true);

  // 10. Create a public sharing link.
  await page.getByTestId("share-button").click();
  await page.getByTestId("share-toggle").click();
  const shareUrl = await page.getByTestId("share-url").inputValue();
  expect(shareUrl).toMatch(/\/share\/[A-Za-z0-9_-]{43}$/);
  expect(shareUrl).not.toContain(canvasId);

  // 11. Another person opens it in an incognito (fresh, signed-out) browser context.
  const incognito = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const viewer = await incognito.newPage();
  const imageResponse = viewer.waitForResponse((r) => /\/api\/share\/.+\/files\//.test(r.url()));
  await viewer.goto(shareUrl);

  // 12. They can view the diagram and screenshot but cannot edit.
  expect((await imageResponse).status()).toBe(200);
  await expect(viewer.getByTestId("share-title")).toHaveText(/Untitled canvas/);
  await expect(viewer.getByTestId("view-only-badge")).toBeVisible();
  await expect(viewer.locator(".excalidraw.excalidraw--view-mode")).toHaveCount(1);
  await expect(viewer.locator("[data-testid=tool-rail]")).toHaveCount(0);
  const anonWrite = await viewer.evaluate(
    (id) => fetch(`/api/items/${id}/content`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ content: {}, baseVersion: 1 }) }).then((r) => r.status),
    canvasId,
  );
  expect(anonWrite).toBe(401);
  const sharedImageUrl = (await imageResponse).url();

  // 13. The owner revokes the link.
  await page.getByTestId("share-revoke").click();
  await expect(page.getByTestId("share-status")).toHaveText(/Private/);
  await page.keyboard.press("Escape");

  // 14. The revoked link no longer provides access (page or images).
  await viewer.reload();
  await expect(viewer.getByTestId("share-unavailable")).toBeVisible();
  expect(await viewer.evaluate((u) => fetch(u).then((r) => r.status), sharedImageUrl)).toBe(404);
  await incognito.close();

  // 15. Create a rich-text document.
  await page.goto("/home");
  await page.getByTestId("quick-document").click();
  await page.waitForURL(/\/doc\//);
  const docId = page.url().split("/doc/")[1];
  await page.getByTestId("doc-title").fill("Release notes");
  const editor = page.getByTestId("doc-editor");
  await editor.click();
  await page.keyboard.type("Context paragraph before the image.");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Explanation paragraph after the image.");

  // 16. Insert a screenshot between the two paragraphs.
  await editor.locator("p").first().click();
  await page.keyboard.press("End");
  await copyScreenshotToClipboard(page, "DOC SHOT", 800, 450);
  await paste(page);
  const figure = page.getByTestId("doc-figure").first();
  await expect(figure).toHaveAttribute("data-attachment-id", /.+/);

  // 17. Resize the screenshot.
  await figure.locator("img").click();
  const handle = (await page.getByTestId("figure-resize").first().boundingBox())!;
  await page.mouse.move(handle.x + 5, handle.y + 5);
  await page.mouse.down();
  await page.mouse.move(handle.x - 220, handle.y + 5, { steps: 10 });
  await page.mouse.up();
  const width = Math.round((await figure.locator("img").boundingBox())!.width);
  expect(width).toBeLessThan(700);
  await page.getByTestId("figure-caption").first().fill("Figure 1 — deployment view");
  await page.getByRole("button", { name: "Align left" }).click();

  // 18. Automatically saved.
  await waitSaved(page);

  // 19. Refresh.
  await page.reload();
  await expect(page.getByTestId("doc-figure").first().locator("img")).toBeVisible();

  // 20. Formatting and positioning intact.
  const blocks = await page.evaluate(() =>
    Array.from(document.querySelectorAll("[data-testid=doc-editor] > *")).map((el) =>
      el.matches("[data-testid=doc-figure]") || el.querySelector("[data-testid=doc-figure]") ? "FIGURE" : (el.textContent ?? "").trim(),
    ),
  );
  expect(blocks.slice(0, 3)).toEqual(["Context paragraph before the image.", "FIGURE", "Explanation paragraph after the image."]);
  const fig = page.getByTestId("doc-figure").first();
  await expect(fig).toHaveAttribute("data-align", "left");
  expect(Math.abs(Math.round((await fig.locator("img").boundingBox())!.width) - width)).toBeLessThanOrEqual(2);
  expect(await fig.locator("img").evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth)).toBe(800);
  await expect(page.getByTestId("figure-caption").first()).toHaveValue("Figure 1 — deployment view");
  await expect(page.getByTestId("doc-title")).toHaveValue("Release notes");

  // 21. Both canvas and document appear in the dashboard.
  await page.goto("/home");
  const activity = page.getByTestId("recent-activity");
  await expect(activity.getByText("Release notes")).toBeVisible();
  await expect(activity.getByText("Untitled canvas")).toBeVisible();

  // 22. Retrieve and edit both later (new session).
  await page.context().clearCookies();
  await signIn(page, email, PASSWORD);
  await page.goto("/documents");
  await page.getByTestId("item-card").filter({ hasText: "Release notes" }).first().click();
  await page.waitForURL(new RegExp(`/doc/${docId}`));
  await page.getByTestId("doc-editor").locator("p").last().click();
  await page.keyboard.press("End");
  await page.keyboard.type(" Edited later.");
  await waitSaved(page);
  const doc = await fetchJson<{ content: { content: { content?: { text: string }[] }[] } }>(page, `/api/items/${docId}/content`);
  expect(JSON.stringify(doc.content)).toContain("Edited later.");

  await page.goto("/canvases");
  await page.getByTestId("item-card").first().click();
  await page.waitForURL(new RegExp(`/canvas/${canvasId}`));
  await page.waitForSelector(".excalidraw canvas.interactive");
  await page.waitForTimeout(600);
  await page.getByTestId("item-title-input").fill("System diagram");
  await waitSaved(page);
  const renamed = await fetchJson<{ title: string; content: Scene["content"] }>(page, `/api/items/${canvasId}/content`);
  expect(renamed.title).toBe("System diagram");
  expect(renamed.content.elements).toHaveLength(elementCount);
});
