import { expect, test } from "@playwright/test";
import { PHOTO, PLACE_PHONE, logIn, register, someoneElse, unique } from "./fixtures";

test("a place registers with a pin and a photo, and the team verifies it", async ({ page, browser }) => {
  const name = `Night Shelter ${unique("n")}`;

  await page.goto("/register");
  await expect(page.getByRole("radio", { name: /^Donor/ })).toBeAttached();
  await expect(page.getByRole("radio", { name: /^Blanket Run team/ })).toHaveCount(0);

  await register(page, "place", unique("manager"));
  await expect(page.getByRole("heading", { name: "Add your place" })).toBeVisible();
  await page.getByLabel("Name of the place").fill(name);
  await page.getByLabel("Area or district").fill("Saket");
  await page.getByLabel("Street address").fill("Gate 2, Press Enclave Road");
  await page.getByLabel("Contact person").fill("Asha Verma");
  await page.getByLabel("Phone").fill(PLACE_PHONE);
  await page.getByRole("button", { name: "Send for review" }).click();
  await expect(page.getByText("Place the pin so drivers can find the gate.")).toBeVisible();
  await expect(page.getByText("Add a photo of the place.")).toBeVisible();

  await page.getByRole("combobox", { name: "Search your area" }).fill("Saket");
  await page.getByRole("option", { name: /^Saket/ }).first().click();
  await expect(page.getByText(/^Pin set at/)).toBeVisible();
  await page.getByLabel("Photo of the place").setInputFiles(PHOTO);
  await page.getByRole("button", { name: "Send for review" }).click();

  await expect(page.getByText("A coordinator is checking your details.")).toBeVisible();
  await expect(page.getByRole("img", { name: `Night shelter: ${name}` })).toBeVisible();

  const team = await someoneElse(browser, page);
  await logIn(team, "team", "team");
  await team.getByRole("navigation", { name: "Waiting for review" }).getByRole("button", { name: new RegExp(name) }).click();
  await expect(team.getByRole("img", { name: `Night shelter: ${name}` })).toBeVisible();
  await expect(team.getByRole("region", { name: `Map with the pin for ${name}` })).toBeVisible();
  await team.getByRole("button", { name: "Verify" }).click();
  await expect(team.getByRole("button", { name: new RegExp(name) })).toHaveCount(0);

  await page.reload();
  await expect(page.getByRole("heading", { name: "Needed tonight" })).toBeVisible();
});
