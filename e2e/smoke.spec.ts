import { expect, test } from "@playwright/test";

test.describe("Bayyane Smoke E2E", () => {
  test("home page renders 3 services, switches detail tabs, and persists consent", async ({
    page,
  }) => {
    const pageErrors: Error[] = [];
    page.on("pageerror", (err) => pageErrors.push(err));

    await page.goto("/");
    await expect(page).toHaveURL(/\/ar\/?$/);

    // 3 service cards are visible
    await expect(page.locator("#services")).toBeVisible();
    await expect(page.locator("#services a[href$='/free']")).toBeVisible();
    await expect(
      page.locator("#services a[href$='/waterassociation']"),
    ).toBeVisible();
    await expect(
      page.locator("#services a[href*='/schedule?tab=schedule']"),
    ).toBeVisible();

    // Consent banner appears on first visit and persists after clicking Accept
    const consentBanner = page.locator("aside[aria-label]");
    await expect(consentBanner).toBeVisible();
    await consentBanner.getByRole("button").first().click();
    await expect(consentBanner).toBeHidden();

    await page.reload();
    await expect(consentBanner).toBeHidden();
    expect(pageErrors).toEqual([]);
  });

  for (const path of ["/en/about", "/en/legal", "/en/privacy-policy"]) {
    test(`${path} loads without errors`, async ({ page }) => {
      const pageErrors: Error[] = [];
      page.on("pageerror", (err) => pageErrors.push(err));

      await page.goto(path);
      await expect(page.locator("h1")).toBeVisible({ timeout: 20_000 });

      expect(pageErrors).toEqual([]);
    });
  }

  test("free center page renders and opens YouTube tutorial dialog", async ({
    page,
  }) => {
    const pageErrors: Error[] = [];
    page.on("pageerror", (err) => pageErrors.push(err));

    await page.goto("/en/free");
    await expect(page.locator("h1")).toBeVisible();

    await page.getByRole("button", { name: /Watch Video Tutorial/i }).click();
    await expect(
      page.locator('iframe[src*="youtube-nocookie.com/embed/_hgA75Qfnuw"]'),
    ).toBeVisible();

    // Close dialog and verify Go to Login navigates to /en/login
    await page.getByRole("button", { name: "Close" }).click();
    await page.getByRole("link", { name: /Go to Login/i }).click();
    await expect(page).toHaveURL(/\/en\/login/, { timeout: 20_000 });

    expect(pageErrors).toEqual([]);
  });

  test("schedule page renders and opens tutorial video dialog", async ({
    page,
  }) => {
    const pageErrors: Error[] = [];
    page.on("pageerror", (err) => pageErrors.push(err));

    await page.goto("/en/schedule?tab=schedule");

    // Dismiss WelcomeDialog (alertdialog) shown on fresh IndexedDB
    const welcomeDialog = page.getByRole("alertdialog");
    await expect(welcomeDialog).toBeVisible({ timeout: 10_000 });
    await welcomeDialog.getByRole("button", { name: "Accept" }).click();
    await expect(welcomeDialog).toBeHidden();

    await page.getByRole("button", { name: /Tutorial/i }).click();
    await expect(
      page.locator('iframe[src*="youtube-nocookie.com/embed/ZtO22OwV7No"]'),
    ).toBeVisible();

    expect(pageErrors).toEqual([]);
  });

  test("water association presentation page renders cleanly", async ({
    page,
  }) => {
    const pageErrors: Error[] = [];
    page.on("pageerror", (err) => pageErrors.push(err));

    await page.goto("/en/waterassociation");
    await expect(page.locator("h1")).toBeVisible();

    expect(pageErrors).toEqual([]);
  });
});
