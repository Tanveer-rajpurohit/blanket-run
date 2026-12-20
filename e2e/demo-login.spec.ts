import { expect, test } from "@playwright/test";

test("each local role signs in directly and can sign out", async ({ page }) => {
  for (const [role, home, account] of [
    [/^Donor/, "/places", "meera"],
    [/^Driver/, "/board", "asha"],
    [/^Shelter or drop point/, "/org", "owner-seva"],
    [/^Blanket Run team/, "/admin", "team"],
  ] as const) {
    await page.goto("/login");
    const radio = page.getByRole("radio", { name: role });
    await expect(async () => {
      await page.locator("label").filter({ has: radio }).click();
      await expect(radio).toBeChecked({ timeout: 500 });
    }).toPass();
    await page.getByRole("button", { name: "Log in with demo account" }).click();
    await expect(page).toHaveURL((url) => url.pathname === home);
    await page.getByLabel(`${account}, account`, { exact: true }).click();
    await page.getByRole("button", { name: "Sign out", exact: true }).click();
    await expect(page).toHaveURL((url) => url.pathname === "/");
    await expect(page.getByRole("link", { name: "Sign in", exact: true })).toBeVisible();
  }
});
