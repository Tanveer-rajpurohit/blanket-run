import { expect, type Browser, type Page } from "@playwright/test";

const API = "http://127.0.0.1:3004/api";
export const PASSWORD = "warm-blankets";
export const PHOTO = "apps/web/public/images/auth/warming-hands.webp";
export const PLACE_PHONE = "+91 98100 11111";

let count = 0;
/** Unique per test and safe as a place id, an account name and an email. */
export const unique = (prefix: string) => `${prefix}-${process.pid.toString(36)}-${Date.now().toString(36)}-${(++count).toString(36)}`;
export const emailOf = (account: string) => `${account}@example.org`;

const roleName = { donor: /^Donor/, driver: /^Driver/, place: /^Shelter or drop point/, team: /^Blanket Run team/ };
type Who = keyof typeof roleName;

async function pickRole(page: Page, who: Who) {
  // The radio itself is visually hidden, so click its card as a person would. A click before the page is ready does nothing.
  const radio = page.getByRole("radio", { name: roleName[who] });
  await expect(async () => {
    await page.locator("label").filter({ has: radio }).click();
    await expect(radio).toBeChecked({ timeout: 500 });
  }).toPass();
}

export async function logIn(page: Page, who: Who, account: string) {
  await page.goto("/login");
  await pickRole(page, who);
  await page.getByRole("button", { name: "Use email and password" }).click();
  await page.getByLabel("Email").fill(emailOf(account));
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Log in" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
}

export async function register(page: Page, who: Who, account: string) {
  await page.goto("/register");
  await pickRole(page, who);
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Your name").fill("Asha Verma");
  await page.getByLabel("Email").fill(emailOf(account));
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/register"));
}

/** A second person, in their own browser session. */
export async function someoneElse(browser: Browser, page: Page): Promise<Page> {
  const context = await browser.newContext({ viewport: page.viewportSize(), baseURL: "http://localhost:3003", reducedMotion: "reduce" });
  return context.newPage();
}

async function api(who: string, path: string, body: object = {}) {
  const res = await fetch(`${API}/${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Demo ${who}` },
    body: JSON.stringify(body),
  });
  expect(res.ok, `${path}: ${await res.clone().text()}`).toBe(true);
}

/**
 * A verified place and the account that runs it, made through the API so each spec tests one flow.
 * Pinned in Dwarka, away from every seeded place, so test places never crowd the map's nearby list.
 */
export async function verifiedPlace(kind: "shelter" | "point", stock = 0) {
  const id = unique(kind);
  const owner = unique("owner");
  await api(`org:${owner}`, "orgs", {
    id, name: `Place ${id}`, city: "Delhi", district: "Dwarka", address: "Gate 2, Sector 10 Market", lat: 28.5823, lon: 77.05,
    takesDonations: kind === "point", housesPeople: kind === "shelter", contactName: "Night manager", phone: PLACE_PHONE,
  });
  await api("coordinator:team", `orgs/${id}/approve`);
  if (stock) await api("coordinator:team", "stock", { pointId: id, kind: "jacket", size: "kids", delta: stock });
  return { id, owner, name: `Place ${id}` };
}
