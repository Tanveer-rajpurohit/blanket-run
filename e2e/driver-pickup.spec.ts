import { expect, test } from "@playwright/test";
import { logIn, register, someoneElse, unique, verifiedPlace } from "./fixtures";

test("a driver collects from a donor, and the place's stock rises when it arrives", async ({ page, browser }) => {
  const place = await verifiedPlace("point");
  const area = `Lane ${unique("a")}`;
  const donor = await someoneElse(browser, page);
  await register(donor, "donor", unique("donor"));
  await donor.goto(`/give/${place.id}`);
  await donor.getByRole("spinbutton", { name: "adult blankets" }).fill("4");
  await donor.getByLabel("Phone").fill("+91 98200 22222");
  await donor.getByRole("checkbox", { name: /Send a driver/ }).check();
  await donor.getByLabel("Pickup area").fill(area);
  await donor.getByRole("button", { name: "Offer 4 items" }).click();
  await expect(donor.getByRole("heading", { name: "Offer sent" })).toBeVisible();

  const manager = await someoneElse(browser, page);
  await logIn(manager, "place", place.owner);
  await manager.getByRole("button", { name: "Accept" }).click();
  await expect(manager.getByText("We're finding a driver.", { exact: false })).toBeVisible();

  await register(page, "driver", unique("driver"));
  await page.goto("/board");
  await page.getByRole("listitem").filter({ hasText: area }).getByRole("button", { name: "Take this pickup" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: area })).toHaveCount(0);
  await page.goto("/me/runs");
  await expect(page.getByRole("link", { name: "+91 98200 22222" })).toBeVisible();
  await page.getByRole("button", { name: "I've collected it" }).click();
  await expect(page.getByText("Collected. The place marks it received", { exact: false })).toBeVisible();

  await manager.reload();
  await manager.getByRole("button", { name: "It arrived" }).click();
  await expect(manager.getByText("Received. 4 adult blankets added to stock.")).toBeVisible();
  await expect(manager.getByRole("region", { name: "Stock here" }).getByText("4", { exact: true })).toBeVisible();
});
