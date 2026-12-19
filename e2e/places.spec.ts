import { expect, test } from "@playwright/test";

const SAKET = { latitude: 28.5245, longitude: 77.2066 };
const MUMBAI = { latitude: 19.076, longitude: 72.8777 };

test("shelters and drop points are separate lists, and Give blankets leads to a place to give", async ({ page }) => {
  await page.goto("/places");
  await expect(page.getByRole("region", { name: "These shelters need you tonight." }).getByRole("link", { name: /Sector 62 Night Shelter/ })).toBeVisible();
  const points = page.getByRole("region", { name: "Got a blanket to spare? Drop it here." });
  await expect(points.getByRole("link", { name: /Hauz Khas Donation Hub/ })).toBeVisible();
  await expect(points.getByRole("link", { name: /Night Shelter/ })).toHaveCount(0);

  await page.getByRole("link", { name: "Give blankets" }).click();
  await expect(page).toHaveURL(/\/give$/);
  await page.getByRole("link", { name: /Hauz Khas Donation Hub/ }).click();
  await expect(page).toHaveURL(/\/give\/hauz-khas$/);
});

test("the map asks where you are first, and its distances don't move with the map", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation(SAKET);
  // A browser that won't say the permission is already given, so the page has to wait for the button.
  await page.addInitScript(() => Object.defineProperty(navigator, "permissions", { value: { query: () => Promise.reject(new Error("unsupported")) } }));
  await page.goto("/map");
  const sheet = page.getByRole("complementary", { name: "Nearby" });
  await expect(sheet.getByRole("heading", { name: "Where are you?" })).toBeVisible();
  await expect(sheet.getByRole("radio")).toHaveCount(0);

  await sheet.getByRole("button", { name: "Use my location" }).click();
  await expect(sheet.getByText("You're near Saket")).toBeVisible();
  await expect(page.getByRole("img", { name: "You are here" })).toBeVisible();
  const hub = sheet.getByRole("button", { name: /Hauz Khas Donation Hub/ });
  const before = await hub.textContent();
  expect(before).toMatch(/\d\.\d km/);
  await page.getByRole("button", { name: "Zoom out" }).click();
  await page.getByRole("button", { name: "Zoom out" }).click();
  await page.waitForTimeout(800);
  expect(await hub.textContent()).toBe(before);
});

test("someone far from Delhi sees their own spot on the map", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation(MUMBAI);
  await page.goto("/map");
  await expect(page.getByText("We only cover Delhi NCR so far.")).toBeVisible();
  await expect(page.getByRole("img", { name: "You are here" })).toBeInViewport();
});

test("the pins show even when the map server doesn't answer", async ({ page }) => {
  await page.route("https://tiles.openfreemap.org/**", (route) => route.abort());
  await page.goto("/map");
  await expect(page.getByRole("button", { name: /needs \d+ items tonight/ }).first()).toBeVisible();
  await expect(page.getByText("The streets didn't load.", { exact: false })).toBeVisible();
});
