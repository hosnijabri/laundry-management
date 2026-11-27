import { expect, test } from "@playwright/test";
import { loginPin } from "./helpers";

test("a worker is blocked from money, reception and owner endpoints on the server", async ({ page }) => {
  await loginPin(page, "Mouna", "2222", /\/workshop/);
  const api = page.request;
  expect((await api.get("/api/dashboard")).status()).toBe(403);
  expect((await api.get("/api/customers?q=2214")).status()).toBe(403);
  expect((await api.get("/api/workshop?tab=WAITING")).status()).toBe(200);

  // Search results never carry money fields.
  const search = await (await api.get("/api/search?q=1002")).json();
  expect(JSON.stringify(search)).not.toMatch(/"(total|paid|priceSnapshot)"/);

  for (const path of ["/reception", "/dashboard", "/settings", "/cash"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/workshop$/);
  }
});

test("signed-out requests are rejected", async ({ request }) => {
  expect((await request.get("/api/workshop")).status()).toBe(401);
  const res = await request.get("/dashboard", { maxRedirects: 0 });
  expect(res.status()).toBe(307);
  expect(res.headers()["location"]).toContain("/login");
});
