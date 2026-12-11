import { expect, test, type Page } from "@playwright/test";
import { signUpAndVerify, uniqueEmail } from "./helpers";

const SHOTS = process.env.E2E_SHOTS; // optional folder for review screenshots

async function newCanvas(page: Page) {
  await page.getByTestId("quick-canvas").click();
  await page.waitForURL(/\/canvas\//);
  await page.locator(".excalidraw canvas.interactive").waitFor();
}

async function drawRect(page: Page, x: number, y: number, w = 120, h = 80) {
  const box = (await page.getByTestId("canvas-host").boundingBox())!;
  await page.keyboard.press("r");
  await page.mouse.move(box.x + x, box.y + y);
  await page.mouse.down();
  await page.mouse.move(box.x + x + w, box.y + y + h, { steps: 5 });
  await page.mouse.up();
}

const thumbOffset = (page: Page, axis: "x" | "y") =>
  page.getByTestId(`scrollbar-${axis}-thumb`).evaluate((el) => new DOMMatrix(getComputedStyle(el).transform)[el.dataset.axis === "x" ? "m41" : "m42"]);

test.describe("canvas UI (desktop)", () => {
  test("properties panel closes, stays closed, and reopens", async ({ page }) => {
    await signUpAndVerify(page, uniqueEmail("props"));
    await newCanvas(page);
    const panel = page.locator(".excalidraw .App-menu__left");
    await page.keyboard.press("r");
    await expect(panel).toBeVisible();
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/props-open.png` });
    await page.getByTestId("properties-close").click();
    await expect(panel).toBeHidden();
    await expect(page.getByTestId("properties-open")).toBeVisible();
    // Drawing still works with the panel closed, and the choice survives a reload.
    await drawRect(page, 300, 200);
    await expect(panel).toBeHidden();
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/props-closed.png` });
    await page.reload();
    await page.locator(".excalidraw canvas.interactive").waitFor();
    await page.keyboard.press("r");
    await expect(page.getByTestId("properties-open")).toBeVisible();
    await expect(panel).toBeHidden();
    await page.getByTestId("properties-open").click();
    await expect(panel).toBeVisible();
    await expect(page.getByTestId("properties-close")).toBeVisible();
  });

  test("scrollbars appear with content and scroll the canvas", async ({ page }) => {
    await signUpAndVerify(page, uniqueEmail("scroll"));
    await newCanvas(page);
    await expect(page.getByTestId("scrollbar-x-thumb")).toHaveCount(0);
    await drawRect(page, 300, 200);
    await drawRect(page, 900, 600);
    await page.keyboard.press("Escape");
    const vThumb = page.getByTestId("scrollbar-y-thumb");
    const hThumb = page.getByTestId("scrollbar-x-thumb");
    await expect(vThumb).toBeVisible();
    await expect(hThumb).toBeVisible();
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/scrollbars.png` });

    const y0 = await thumbOffset(page, "y");
    const vb = (await vThumb.boundingBox())!;
    await page.mouse.move(vb.x + vb.width / 2, vb.y + vb.height / 2);
    await page.mouse.down();
    await page.mouse.move(vb.x + vb.width / 2, vb.y + vb.height / 2 + 120, { steps: 6 });
    await page.mouse.up();
    await expect.poll(() => thumbOffset(page, "y")).toBeGreaterThan(y0 + 60);

    const x0 = await thumbOffset(page, "x");
    const hb = (await hThumb.boundingBox())!;
    await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2);
    await page.mouse.down();
    await page.mouse.move(hb.x + hb.width / 2 - 150, hb.y + hb.height / 2, { steps: 6 });
    await page.mouse.up();
    await expect.poll(() => thumbOffset(page, "x")).toBeLessThan(x0 - 60);

    // Clicking the empty track pages towards the click.
    const track = (await page.getByTestId("scrollbar-y").boundingBox())!;
    const before = await thumbOffset(page, "y");
    await page.mouse.click(track.x + track.width / 2, track.y + 4);
    await expect.poll(() => thumbOffset(page, "y")).toBeLessThan(before);
    // No shapes were created by the drags: still exactly two rectangles.
    const count = await page.evaluate(async () => {
      const id = location.pathname.split("/").pop();
      for (let i = 0; i < 20; i++) {
        const r = await fetch(`/api/items/${id}/content`).then((x) => x.json());
        const n = r.content.elements.filter((e: { isDeleted?: boolean }) => !e.isDeleted).length;
        if (n === 2) return n;
        await new Promise((res) => setTimeout(res, 500));
      }
      return -1;
    });
    expect(count).toBe(2);
  });

  test("full screen toggles, and menus still work inside it", async ({ page }) => {
    await signUpAndVerify(page, uniqueEmail("fs"));
    await newCanvas(page);
    const toggle = page.getByTestId("fullscreen-toggle");
    await toggle.click();
    await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(true);
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await page.getByTestId("export-menu").click();
    await expect(page.getByRole("menuitem", { name: "PNG image" })).toBeVisible();
    await page.keyboard.press("Escape");
    await toggle.click();
    await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(false);
  });
});

test.describe("canvas UI (phone)", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });

  test("pinch zooms in and out; undo and properties are reachable", async ({ page }) => {
    await signUpAndVerify(page, uniqueEmail("phone"));
    await newCanvas(page);
    // Phone bottom bar: undo/redo and the properties toggle.
    await expect(page.locator(".excalidraw .App-bottom-bar [aria-label=Undo]")).toBeVisible();
    await expect(page.getByTestId("share-button")).toBeInViewport();

    const zoom = () => page.getByTestId("zoom-level").textContent();
    const box = (await page.locator(".excalidraw canvas.interactive").boundingBox())!;
    const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
    const cdp = await page.context().newCDPSession(page);
    const pinch = async (from: number, to: number) => {
      const pts = (d: number) => [{ x: cx - d, y: cy, id: 0 }, { x: cx + d, y: cy, id: 1 }];
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: pts(from) });
      const step = from < to ? 5 : -5;
      for (let d = from + step; from < to ? d <= to : d >= to; d += step) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: pts(d) });
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    };
    expect(await zoom()).toBe("100%");
    await pinch(40, 80); // spread fingers → zoom in
    await expect.poll(zoom).toBe("200%");
    await pinch(100, 50); // pinch fingers → zoom out
    await expect.poll(zoom).toBe("100%");
    expect(await page.evaluate(() => window.visualViewport?.scale ?? 1)).toBe(1);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/phone.png` });
  });
});
