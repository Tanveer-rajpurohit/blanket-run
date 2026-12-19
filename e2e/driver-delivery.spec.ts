import { expect, test } from "@playwright/test";
import { logIn, register, someoneElse, unique, verifiedPlace } from "./fixtures";

test("a shelter asks, a driver delivers, and only the right door code finishes it", async ({ page, browser }) => {
  const shelter = await verifiedPlace("shelter");
  await verifiedPlace("point", 30);

  const manager = await someoneElse(browser, page);
  await logIn(manager, "place", shelter.owner);
  await manager.getByRole("button", { name: "Ask for more items" }).click();
  await manager.getByRole("button", { name: /kids. jackets/i }).click();
  await manager.getByRole("spinbutton", { name: "How many" }).fill("5");
  await manager.getByRole("button", { name: "Next", exact: true }).click();
  await manager.getByRole("button", { name: "Post it" }).click();
  await expect(manager.getByText("0 of 5 covered")).toBeVisible();

  await register(page, "driver", unique("driver"));
  await page.goto("/board");
  await page.getByRole("listitem").filter({ hasText: shelter.name }).getByRole("button", { name: "Take 5" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: `at ${shelter.name}` })).toHaveCount(0);
  await page.goto("/me/runs");
  await page.getByRole("button", { name: "I've picked it up" }).click();

  await manager.reload();
  const code = (await manager.getByText(/^\d{4}$/).textContent())!;
  const doorCode = page.getByLabel(`Door code from ${shelter.name}`);
  await doorCode.fill(code === "0000" ? "1111" : "0000");
  await page.getByRole("button", { name: "Finish delivery" }).click();
  await expect(page.getByText("That code doesn't match. Ask the shelter to read it again.")).toBeVisible();
  await doorCode.fill(code);
  await page.getByRole("button", { name: "Finish delivery" }).click();
  await expect(page.getByText("Delivered 5", { exact: false })).toBeVisible();

  await manager.reload();
  await expect(manager.getByRole("heading", { name: /Arrived tonight/ })).toBeVisible();
});
