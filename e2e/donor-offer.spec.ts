import { expect, test } from "@playwright/test";
import { PLACE_PHONE, logIn, register, someoneElse, unique, verifiedPlace } from "./fixtures";

test("a donor offers items, the place accepts, and they chat", async ({ page, browser }) => {
  const place = await verifiedPlace("point");
  await register(page, "donor", unique("donor"));
  await page.goto(`/give/${place.id}`);
  await page.getByRole("spinbutton", { name: "adult blankets" }).fill("3");
  await page.getByLabel("Phone").fill("+91 98200 22222");
  await page.getByRole("button", { name: "Offer 3 items" }).click();
  await expect(page.getByRole("heading", { name: "Offer sent" })).toBeVisible();
  await page.getByRole("link", { name: "See my offers" }).click();
  await expect(page.getByText(`You offered 3 items to ${place.name}`)).toBeVisible();
  await expect(page.getByText(PLACE_PHONE)).toHaveCount(0);

  const manager = await someoneElse(browser, page);
  await logIn(manager, "place", place.owner);
  await manager.getByRole("button", { name: "Accept" }).click();
  await expect(manager.getByText("+91 98200 22222")).toBeVisible();

  await page.reload();
  await expect(page.getByRole("link", { name: PLACE_PHONE })).toBeVisible();
  await page.getByText(/^Chat with/).click();
  await page.getByPlaceholder("Agree a time, a gate, a landmark.").fill("I'll be there at 8.");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("I'll be there at 8.")).toBeVisible();

  await manager.reload();
  await manager.getByText(/^Chat with/).click();
  await expect(manager.getByText("I'll be there at 8.")).toBeVisible();
});
