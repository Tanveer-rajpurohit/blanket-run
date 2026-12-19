import { expect, test } from "@playwright/test";

test("the landing story scrolls to morning and leads into the app", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("The right shelter.");
  await expect(page.getByRole("link", { name: "Give blankets" })).toBeVisible();
  await expect(page.getByText(/items needed tonight at \d+ shelters?/)).toBeVisible();

  // Stop once in every chapter, so each scene is drawn.
  for (let screen = 1; screen < 14; screen++) {
    await page.evaluate((n) => window.scrollTo(0, n * window.innerHeight), screen);
    await page.waitForTimeout(120);
  }
  const drive = page.getByRole("link", { name: /^Drive Pick a delivery/ });
  await expect(drive).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBe(0);
  expect(errors).toEqual([]);
  await drive.click();
  await expect(page.getByRole("heading", { name: "Deliveries tonight" })).toBeVisible();
});
