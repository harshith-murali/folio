import { expect, type Page } from "@playwright/test";

export const PASSWORD = "correct-horse-42";

export function uniqueEmail(tag: string) {
  return `${tag}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;
}

/** Reads the newest link for `email` from the dev mailbox (DEV_MAILBOX=1). */
export async function latestMailLink(page: Page, email: string, subject: RegExp) {
  for (let i = 0; i < 20; i++) {
    await page.goto("/dev/mailbox");
    const card = page.locator("[data-testid=mail]").filter({ hasText: email }).filter({ hasText: subject }).first();
    if (await card.count()) return (await card.locator("[data-testid=mail-link]").getAttribute("href"))!;
    await page.waitForTimeout(500);
  }
  throw new Error(`No email for ${email}`);
}

export async function signUpAndVerify(page: Page, email: string, name = "Test User") {
  await page.goto("/sign-up");
  await page.fill("input[name=name]", name);
  await page.fill("input[name=email]", email);
  await page.fill("input[name=password]", PASSWORD);
  await page.click("button[type=submit]");
  await page.waitForURL(/verify-email/);
  const link = await latestMailLink(page, email, /Verify/);
  await page.goto(link);
  await page.waitForURL(/\/home/);
}

export async function signIn(page: Page, email: string, password = PASSWORD) {
  await page.goto("/sign-in");
  await page.fill("input[name=email]", email);
  await page.fill("input[name=password]", password);
  await page.click("button[type=submit]");
  await page.waitForURL(/\/home/);
}

/** Puts a generated PNG "screenshot" on the real system clipboard. */
export async function copyScreenshotToClipboard(page: Page, label = "SCREENSHOT", w = 640, h = 360) {
  await page.evaluate(
    async ([label, w, h]) => {
      const c = document.createElement("canvas");
      c.width = w as number;
      c.height = h as number;
      const g = c.getContext("2d")!;
      g.fillStyle = "#1e293b";
      g.fillRect(0, 0, c.width, c.height);
      g.fillStyle = "#38bdf8";
      g.font = "bold 40px sans-serif";
      g.fillText(label as string, 40, (h as number) / 2);
      const blob = await new Promise<Blob>((r) => c.toBlob((b) => r(b!), "image/png"));
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
    },
    [label, w, h],
  );
}

export async function waitSaved(page: Page) {
  await expect(page.locator("[data-testid=save-status]")).toHaveAttribute("data-status", "saved", { timeout: 30_000 });
}

export const paste = (page: Page) => page.keyboard.press(process.platform === "darwin" ? "Meta+V" : "Control+V");
