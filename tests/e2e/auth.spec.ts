import { expect, test } from "@playwright/test";
import { PASSWORD, latestMailLink, signIn, signUpAndVerify, uniqueEmail } from "./helpers";

test.describe("authentication", () => {
  test("protected routes redirect signed-out visitors", async ({ page }) => {
    for (const path of ["/home", "/canvases", "/trash", "/settings"]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/sign-in/);
    }
    const api = await page.evaluate(() => fetch("/api/items").then((r) => r.status));
    expect(api).toBe(401);
  });

  test("unverified accounts can't sign in; wrong passwords are rejected", async ({ page }) => {
    const email = uniqueEmail("unverified");
    await page.goto("/sign-up");
    await page.fill("input[name=email]", email);
    await page.fill("input[name=password]", PASSWORD);
    await page.click("button[type=submit]");
    await page.waitForURL(/verify-email/);

    await page.goto("/sign-in");
    await page.fill("input[name=email]", email);
    await page.fill("input[name=password]", PASSWORD);
    await page.click("button[type=submit]");
    await expect(page.getByText(/isn.t verified yet/)).toBeVisible();
    await expect(page).toHaveURL(/sign-in/);

    // Verify, then try a wrong password.
    await page.goto(await latestMailLink(page, email, /Verify/));
    await page.waitForURL(/\/home/);
    await page.context().clearCookies();
    await page.goto("/sign-in");
    await page.fill("input[name=email]", email);
    await page.fill("input[name=password]", "not-the-password");
    await page.click("button[type=submit]");
    await expect(page.locator("p[role=alert]")).toHaveText(/Incorrect email or password/);
  });

  test("re-registering an existing email reveals nothing and changes nothing", async ({ page }) => {
    const email = uniqueEmail("dupe");
    await signUpAndVerify(page, email);
    await page.context().clearCookies();
    await page.goto("/sign-up");
    await page.fill("input[name=email]", email);
    await page.fill("input[name=password]", "attacker-password-9");
    await page.click("button[type=submit]");
    // Same response as a new sign-up, so the form can't be used to discover registered emails…
    await page.waitForURL(/verify-email/);
    // …and the original password still works while the attacker's doesn't.
    await signIn(page, email);
    await page.context().clearCookies();
    await page.goto("/sign-in");
    await page.fill("input[name=email]", email);
    await page.fill("input[name=password]", "attacker-password-9");
    await page.click("button[type=submit]");
    await expect(page.locator("p[role=alert]")).toBeVisible();
  });

  test("forgot password → reset → old password stops working, sessions revoked", async ({ page, browser }) => {
    const email = uniqueEmail("reset");
    await signUpAndVerify(page, email);

    // A second device stays signed in until the reset.
    const other = await browser.newContext();
    const otherPage = await other.newPage();
    await signIn(otherPage, email);

    await page.context().clearCookies();
    await page.goto("/forgot-password");
    await page.fill("input[name=email]", email);
    await page.click("button[type=submit]");
    await expect(page.getByText(/reset link is on its way/)).toBeVisible();

    await page.goto(await latestMailLink(page, email, /Reset/));
    await page.waitForURL(/reset-password\?token=/);
    await page.fill("input[name=password]", "brand-new-password-1");
    await page.fill("input[name=confirm]", "brand-new-password-1");
    await page.click("button[type=submit]");
    await page.waitForURL(/sign-in\?reset=1/);

    await page.fill("input[name=email]", email);
    await page.fill("input[name=password]", PASSWORD);
    await page.click("button[type=submit]");
    await expect(page.locator("p[role=alert]")).toBeVisible();

    await signIn(page, email, "brand-new-password-1");
    await expect(page).toHaveURL(/\/home/);

    await otherPage.goto("/home");
    await expect(otherPage).toHaveURL(/sign-in/);
    await other.close();
  });

  test("logout ends the session", async ({ page }) => {
    await signUpAndVerify(page, uniqueEmail("logout"));
    await page.getByTestId("user-menu").click();
    await page.getByRole("menuitem", { name: "Sign out" }).click();
    await page.waitForURL(/sign-in/);
    await page.goto("/home");
    await expect(page).toHaveURL(/sign-in/);
  });

  test("users can't read or modify each other's content", async ({ page, browser }) => {
    await signUpAndVerify(page, uniqueEmail("owner"));
    await page.getByTestId("quick-document").click();
    await page.waitForURL(/\/doc\//);
    const docId = page.url().split("/doc/")[1];

    const ctx = await browser.newContext();
    const intruder = await ctx.newPage();
    await signUpAndVerify(intruder, uniqueEmail("intruder"));
    const statuses = await intruder.evaluate(async (id) => {
      const s = (r: Response) => r.status;
      return {
        read: await fetch(`/api/items/${id}/content`).then(s),
        write: await fetch(`/api/items/${id}/content`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ content: { type: "doc", content: [] }, baseVersion: 1 }) }).then(s),
        rename: await fetch(`/api/items/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title: "pwned" }) }).then(s),
        share: await fetch(`/api/items/${id}/share`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "enable" }) }).then(s),
        upload: await (async () => {
          const fd = new FormData();
          fd.append("file", new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], { type: "image/png" }), "x.png");
          fd.append("itemId", id);
          return fetch("/api/uploads", { method: "POST", body: fd }).then(s);
        })(),
      };
    }, docId);
    expect(statuses).toEqual({ read: 404, write: 404, rename: 404, share: 404, upload: 404 });
    await intruder.goto(`/doc/${docId}`);
    await expect(intruder.getByTestId("not-found")).toBeVisible();
    await ctx.close();
  });

  test("account deletion removes the user and their content", async ({ page }) => {
    const email = uniqueEmail("delete");
    await signUpAndVerify(page, email);
    await page.getByTestId("quick-document").click();
    await page.waitForURL(/\/doc\//);
    const docId = page.url().split("/doc/")[1];
    await page.goto("/settings");
    const form = page.getByTestId("delete-account-form");
    await form.locator("input[type=password]").fill(PASSWORD);
    await form.locator("input:not([type=password])").fill("delete my account");
    await form.getByRole("button", { name: "Delete account" }).click();
    await page.waitForURL((u) => u.pathname === "/");
    await page.goto("/sign-in");
    await page.fill("input[name=email]", email);
    await page.fill("input[name=password]", PASSWORD);
    await page.click("button[type=submit]");
    await expect(page.locator("p[role=alert]")).toBeVisible();
    expect(await page.evaluate((id) => fetch(`/api/items/${id}/content`).then((r) => r.status), docId)).toBe(401);
  });
});
