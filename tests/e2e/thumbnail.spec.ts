import { expect, test } from "@playwright/test";
import { signUpAndVerify, uniqueEmail, waitSaved } from "./helpers";

test("canvas thumbnails are throttled: one on first save, one when the editor closes", async ({ page }) => {
  await signUpAndVerify(page, uniqueEmail("thumb"));
  let posts = 0;
  page.on("request", (r) => {
    if (r.method() === "POST" && /\/thumbnail$/.test(r.url())) posts++;
  });
  await page.getByTestId("quick-canvas").click();
  await page.waitForURL(/\/canvas\//);
  const host = page.getByTestId("canvas-host");
  await host.waitFor();
  const box = (await host.boundingBox())!;
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press("r");
    await page.mouse.move(box.x + 200 + i * 120, box.y + 200);
    await page.mouse.down();
    await page.mouse.move(box.x + 280 + i * 120, box.y + 280, { steps: 4 });
    await page.mouse.up();
    await page.keyboard.press("Escape");
    await waitSaved(page);
    await page.waitForTimeout(1500);
  }
  expect(posts).toBe(1);
  await page.getByRole("link", { name: "Back to workspace" }).click();
  await page.waitForURL(/\/home/);
  await expect.poll(() => posts, { timeout: 10_000 }).toBe(2);
});
