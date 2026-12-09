import { expect, test } from "@playwright/test";
import { createOrder, loginOwner, loginPin, logout } from "./helpers";

test("owner signs in, switches language and theme", async ({ page }) => {
  await loginOwner(page);
  await expect(page.getByRole("heading", { name: /^Good (morning|afternoon|evening), Nour$/ })).toBeVisible();
  await expect(page.getByText("Active orders")).toBeVisible();

  await page.getByRole("button", { name: "Language" }).click();
  await page.getByRole("menuitemradio", { name: "Français" }).click();
  await expect(page.getByRole("heading", { name: /^(Bonjour|Bon après-midi,|Bonsoir) Nour$/ })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");

  await page.getByRole("button", { name: "Langue" }).click();
  await page.getByRole("menuitemradio", { name: "العربية" }).click();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("heading", { name: /^(صباح الخير|طاب يومك|مساء الخير)، Nour$/ })).toBeVisible();

  await page.getByRole("button", { name: "الوضع الفاتح أو الداكن" }).click();
  await expect(page.locator("html")).toHaveClass(/dark|light/);
});

test("reception creates an order and prints both tickets", async ({ page }) => {
  await loginPin(page, "Sami", "1111", /\/reception/);
  const number = await createOrder(page, ["Shirt", "Suit"]);
  await expect(page.getByRole("main").getByText(`Order ${number} saved`)).toBeVisible();
  // Shirt + suit (jacket + trousers) = 3 garments with codes -01..-03
  await expect(page.getByText(`${number}-03`).first()).toBeVisible();

  await page.goto(page.url().replace(/\/orders\/([^?]+).*/, "/print/ticket/$1?copy=both"));
  await expect(page.locator(".ticket")).toHaveCount(2);
  await expect(page.locator(".ticket .t-number").first()).toHaveText(String(number));
});

test("order goes from reception through the workshop to collection", async ({ page }) => {
  await loginPin(page, "Sami", "1111", /\/reception/);
  const number = await createOrder(page, ["Shirt", "Trousers"]);
  await logout(page);

  // Worker on a phone-sized screen moves the order to READY.
  await page.setViewportSize({ width: 390, height: 844 });
  await loginPin(page, "Mouna", "2222", /\/workshop/);
  await page.getByLabel("Order number, garment code or phone").fill(String(number));
  await page.getByRole("button", { name: "Open", exact: true }).click();
  await expect(page).toHaveURL(/\/workshop\/.+/);
  for (const step of [/from Waiting to Washing/, /from Washing to Drying/, /from Drying to Ironing/, /from Ironing to Quality check/]) {
    await page.getByRole("button", { name: step }).click();
    await expect(page.getByRole("button", { name: step })).toHaveCount(0);
  }
  await page.getByRole("button", { name: /mark ready/ }).click();
  await page.getByLabel("Rack slot").fill("b7");
  await page.getByText("I counted 2 garments").click();
  await page.getByRole("button", { name: "Mark ready" }).click();
  await expect(page.getByText("Rack B-7")).toBeVisible();
  await expect(page.getByRole("link", { name: "Notify on WhatsApp" })).toHaveAttribute("href", /^https:\/\/wa\.me\/216\d{8}\?text=/);
  await logout(page);

  // Reception hands it over and takes the balance.
  await page.setViewportSize({ width: 1280, height: 860 });
  await loginPin(page, "Sami", "1111", /\/reception/);
  await page.goto("/collect");
  await page.getByRole("link", { name: new RegExp(`^${number}`) }).click();
  await page.getByText("I counted 2 garments with the customer").click();
  await page.getByRole("button", { name: /hand over/i }).click();
  await expect(page.getByRole("main").getByText(/^Collected .+ · Sami$/)).toBeVisible();
  await expect(page.getByRole("main").getByText("Collected", { exact: true }).first()).toBeVisible();
});
