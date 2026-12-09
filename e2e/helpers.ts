import { expect, type Page } from "@playwright/test";

export const OWNER = { email: "owner@example.com", password: "Demo-Owner-2026!" };

/** Force English so selectors are stable (the app defaults to Arabic). */
export async function setEnglishCookie(page: Page) {
  await page.context().addCookies([{ name: "locale", value: "en", url: "http://localhost:3000" }]);
}

/** The shop's own device: someone has signed in on it before, so the staff PIN list shows. */
async function asShopDevice(page: Page) {
  await page.context().addCookies([{ name: "tenant", value: "yasmine", url: "http://localhost:3000" }]);
}

export async function loginOwner(page: Page) {
  await setEnglishCookie(page);
  await asShopDevice(page);
  await page.goto("/login");
  await page.getByRole("tab", { name: "Owner" }).click();
  await page.getByLabel("Email").fill(OWNER.email);
  await page.getByLabel("Password").fill(OWNER.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/dashboard/);
  await afterLogin(page);
}

export async function loginPin(page: Page, name: string, pin: string, home: RegExp) {
  await setEnglishCookie(page);
  await asShopDevice(page);
  await page.goto("/login");
  await page.getByRole("button", { name: new RegExp(`^${name}`) }).click();
  for (const d of pin) await page.getByRole("button", { name: d, exact: true }).click();
  await expect(page).toHaveURL(home);
  await afterLogin(page);
}

/** Sign-in applies the user's saved language; switch back to English for stable selectors. */
async function afterLogin(page: Page) {
  await setEnglishCookie(page);
  await page.reload();
}

export async function logout(page: Page) {
  await page.getByRole("button", { name: "Account" }).click();
  await page.getByRole("menuitem", { name: /Switch user|Sign out/ }).click();
  await expect(page).toHaveURL(/\/login/);
}

/** Creates an order at reception for a fresh customer and returns its number. */
export async function createOrder(page: Page, garments: string[], phone = `2${String(Date.now()).slice(-7)}`): Promise<number> {
  await page.goto("/reception");
  await page.getByLabel("Customer phone or name").fill(phone);
  await page.getByPlaceholder("New customer's name").fill("Smoke Test");
  await page.getByRole("button", { name: "Add customer" }).click();
  for (const g of garments) await page.getByRole("button", { name: new RegExp(`^${g}`) }).first().click();
  const lines = page.locator("ol > li");
  const count = await lines.count();
  for (let i = 0; i < count; i++) {
    // Each line is a summary row; its details open in a dialog.
    await lines.nth(i).getByRole("button", { name: /Choose a colour/ }).click();
    await page.getByRole("dialog").getByRole("button", { name: "White", exact: true }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Done" }).click();
  }
  await page.getByText("Garments inspected: no remarks").click();
  await page.getByRole("button", { name: "Save & print" }).click();
  await expect(page).toHaveURL(/\/orders\/.+\?new=1/);
  const heading = await page.getByRole("heading", { level: 1 }).innerText();
  return Number(/(\d{4,})/.exec(heading)![1]);
}
