import { expect, test, type Page } from "@playwright/test";
import { signUpAndVerify, uniqueEmail } from "./helpers";

const SHOTS = process.env.E2E_SHOTS;

async function newCanvas(page: Page) {
  await page.getByTestId("quick-canvas").click();
  await page.waitForURL(/\/canvas\//);
  await page.locator(".excalidraw canvas.interactive").waitFor();
}

/** Live (non-deleted) element count, read from the saved canvas once it settles on `expected`. */
async function savedCount(page: Page, expected: number) {
  await expect
    .poll(
      () =>
        page.evaluate(async () => {
          const id = location.pathname.split("/").pop();
          const r = await fetch(`/api/items/${id}/content`).then((x) => x.json());
          return r.content.elements.filter((e: { isDeleted?: boolean }) => !e.isDeleted).length;
        }),
      { timeout: 20_000 },
    )
    .toBe(expected);
}

test.describe("touch (iPad, no keyboard)", () => {
  test.use({ viewport: { width: 1180, height: 820 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });

  test("draw, duplicate, delete, more menu, undo, pen mode and pinch — all by touch", async ({ page }) => {
    await signUpAndVerify(page, uniqueEmail("ipad"));

    // Dashboard card menus are reachable without hover.
    await page.getByTestId("quick-canvas").click();
    await page.waitForURL(/\/canvas\//);
    await page.locator(".excalidraw canvas.interactive").waitFor();
    expect(await page.evaluate(() => matchMedia("(pointer: coarse)").matches)).toBe(true);

    const cdp = await page.context().newCDPSession(page);
    const host = (await page.getByTestId("canvas-host").boundingBox())!;
    const touchDrag = async (x0: number, y0: number, x1: number, y1: number) => {
      const p = (x: number, y: number) => [{ x: host.x + x, y: host.y + y, id: 1 }];
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: p(x0, y0) });
      for (let i = 1; i <= 8; i++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: p(x0 + ((x1 - x0) * i) / 8, y0 + ((y1 - y0) * i) / 8) });
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    };

    // Rail buttons are finger-sized.
    const rect = page.getByTestId("tool-rail").locator("[data-tool=rectangle]");
    expect((await rect.boundingBox())!.width).toBeGreaterThanOrEqual(40);

    await rect.tap();
    await touchDrag(300, 250, 480, 360);
    const toolbar = page.getByTestId("selection-toolbar");
    await expect(toolbar).toBeVisible();
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/ipad-toolbar.png` });
    await savedCount(page, 1);

    await page.getByTestId("selection-duplicate").tap();
    await savedCount(page, 2);

    await page.getByTestId("selection-more").tap();
    const menu = page.locator(".excalidraw .context-menu");
    await expect(menu).toBeVisible();
    await expect(menu.getByText("Bring to front")).toBeVisible();
    await expect(menu.getByText(/^Copy$/)).toBeVisible();
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/ipad-more.png` });
    await menu.getByText("Bring to front").tap();
    await expect(menu).toBeHidden();

    await expect(toolbar).toBeVisible();
    await page.getByTestId("selection-delete").tap();
    await expect(toolbar).toBeHidden();
    await savedCount(page, 1);

    // Undo without a keyboard.
    await page.locator(".excalidraw [aria-label=Undo]").first().tap();
    await savedCount(page, 2);

    // Apple Pencil pen mode toggle is offered on touch screens.
    const pen = page.getByTestId("pen-mode");
    await expect(pen).toBeVisible();
    await pen.tap();
    await expect(pen).toHaveAttribute("aria-pressed", "true");
    await pen.tap();
    await expect(pen).toHaveAttribute("aria-pressed", "false");

    // Two-finger pinch zooms the canvas.
    const zoom = () => page.getByTestId("zoom-level").textContent();
    const cx = host.x + host.width / 2, cy = host.y + host.height / 2;
    const two = (d: number) => [{ x: cx - d, y: cy, id: 0 }, { x: cx + d, y: cy, id: 1 }];
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: two(50) });
    for (let d = 55; d <= 100; d += 5) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: two(d) });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await expect.poll(zoom).toBe("200%");

    // Back on the dashboard, card actions are visible without hovering.
    await page.getByRole("link", { name: "Back to workspace" }).tap();
    await page.waitForURL(/\/home/);
    const cardMenu = page.locator("[aria-label*='actions' i]").first();
    await expect(cardMenu).toBeVisible();
    expect(await cardMenu.evaluate((el) => Number(getComputedStyle(el.parentElement!).opacity))).toBe(1);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/ipad-home.png` });
  });
});

test("mouse: selection toolbar delete can be undone", async ({ page }) => {
  await signUpAndVerify(page, uniqueEmail("seltb"));
  await newCanvas(page);
  const host = (await page.getByTestId("canvas-host").boundingBox())!;
  await page.keyboard.press("r");
  await page.mouse.move(host.x + 400, host.y + 300);
  await page.mouse.down();
  await page.mouse.move(host.x + 560, host.y + 400, { steps: 5 });
  await page.mouse.up();
  await expect(page.getByTestId("selection-toolbar")).toBeVisible();
  // While dragging the shape the toolbar gets out of the way.
  await page.mouse.move(host.x + 480, host.y + 302);
  await page.mouse.down();
  await page.mouse.move(host.x + 520, host.y + 340, { steps: 4 });
  await expect(page.getByTestId("selection-toolbar")).toBeHidden();
  await page.mouse.up();
  await expect(page.getByTestId("selection-toolbar")).toBeVisible();
  await page.getByTestId("selection-delete").click();
  await savedCount(page, 0);
  await page.keyboard.press("Control+z");
  await savedCount(page, 1);
});
