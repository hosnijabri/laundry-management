import { expect, test } from "@playwright/test";
import { createOrder, loginOwner, loginPin, logout } from "./helpers";

test("reception discount needs a manager PIN", async ({ page }) => {
  await loginPin(page, "Sami", "1111", /\/reception/);
  await page.goto("/reception");
  await page.getByLabel("Customer phone or name").fill("20000001");
  await page.locator("main button").filter({ hasText: "20000001" }).first().click();
  await page.getByRole("button", { name: /^Shirt/ }).click();
  await page.locator("ol > li").first().getByRole("button", { name: /Choose a colour/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Black", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Done" }).click();
  await page.getByText("Garments inspected: no remarks").click();
  await page.getByLabel("Discount").fill("1");
  const save = page.getByRole("button", { name: "Save & print" });
  await expect(save).toBeDisabled();
  await page.getByLabel("Manager PIN").fill("0000");
  await save.click();
  await expect(page.getByText("That manager PIN is not valid.")).toBeVisible();
  await page.getByLabel("Manager PIN").fill("9999");
  await save.click();
  await expect(page).toHaveURL(/\/orders\/.+\?new=1/);
  await expect(page.getByRole("main").getByText("Discount", { exact: true }).first()).toBeVisible();
});

test("a reported issue blocks ready until the owner resolves it", async ({ page }) => {
  await loginPin(page, "Sami", "1111", /\/reception/);
  await createOrder(page, ["Shirt"]);
  const orderUrl = page.url().replace(/\?.*$/, "").replace("/orders/", "/workshop/");
  await logout(page);

  await loginPin(page, "Hichem", "3333", /\/workshop/);
  // Station warning: device is stationed at Ironing, the order is Waiting.
  await page.getByLabel("My station").click();
  await page.getByRole("option", { name: "Ironing" }).click();
  await page.goto(orderUrl);
  await expect(page.getByText(/Check the tag: order \d+ is at “Waiting”, not at Ironing/)).toBeVisible();

  await page.getByRole("button", { name: "Report a problem" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Damage" }).click();
  await page.getByLabel("Details").fill("Torn sleeve");
  await page.getByRole("button", { name: "Report and put on hold" }).click();
  await expect(page.getByText("Waiting for a manager's decision.")).toBeVisible();
  await expect(page.getByText("This order cannot be marked ready until the problem is resolved.")).toBeVisible();
  await logout(page);

  await loginOwner(page);
  await page.goto(orderUrl);
  await page.getByRole("button", { name: "Resolve" }).click();
  await page.getByRole("dialog").getByRole("button", { name: /Treat again/ }).click();
  await page.getByRole("button", { name: "Confirm decision" }).click();
  await expect(page.getByText("Problem resolved.")).toBeVisible();
  // Retry sends the shirt (wash + iron) back to the first processing stage.
  await expect(page.getByRole("listitem").filter({ hasText: /-01/ }).getByText("Washing", { exact: true })).toBeVisible();
});

test("register closes with a difference and reopens", async ({ page }) => {
  await loginPin(page, "Sami", "1111", /\/reception/);
  await page.goto("/cash");
  if (await page.getByRole("button", { name: "Open register" }).isVisible()) {
    await page.getByRole("button", { name: "Open register" }).click();
    await expect(page.getByText("Register opened.")).toBeVisible();
  }
  await page.getByLabel("Cash counted in drawer").fill("1");
  await expect(page.getByText(/^Difference: -/)).toBeVisible();
  await page.getByRole("button", { name: "Close register" }).click();
  await expect(page.getByText(/Register closed\. Difference: -/)).toBeVisible();
  await page.getByRole("button", { name: "Open register" }).click();
  await expect(page.getByText("Register opened.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Close register" })).toBeVisible();
});

test("each workshop only works on its own items of a mixed order", async ({ page }) => {
  await loginPin(page, "Sami", "1111", /\/reception/);
  const number = await createOrder(page, ["Shirt", "Carpet"]);
  await logout(page);

  const openOrder = async () => {
    await page.goto("/workshop");
    await page.getByLabel("Order number, garment code or phone").fill(String(number));
    await page.getByRole("button", { name: "Open", exact: true }).click();
    await expect(page).toHaveURL(/\/workshop\/[0-9a-f-]{36}/);
  };
  const item = (code: string) => page.locator("main li").filter({ hasText: `${number}-${code}` });

  // Carpets workshop: may move the carpet, not the shirt.
  await loginPin(page, "Fethi", "4444", /\/workshop/);
  await openOrder();
  await expect(item("01").getByRole("button")).toHaveCount(0);
  await expect(item("02").getByRole("button", { name: "Washing" })).toBeVisible();
  await page.getByRole("button", { name: "Move 1 from Waiting to Washing" }).click();
  await expect(item("02").getByText("Washing")).toBeVisible();
  await logout(page);

  // Main laundry: the reverse.
  await loginPin(page, "Mouna", "2222", /\/workshop/);
  await openOrder();
  await expect(item("02").getByRole("button")).toHaveCount(0);
  await expect(item("01").getByRole("button", { name: "Washing" })).toBeVisible();
});

test("stock summary opens from the dashboard and agrees with it", async ({ page }) => {
  await loginOwner(page);
  await page.goto("/dashboard");
  const shopCard = page.getByRole("link", { name: /Garments in the shop/ });
  await expect(shopCard).toBeVisible();
  const onDashboard = Number(/\d+/.exec((await shopCard.innerText()).split("\n").find((l) => /^\d+$/.test(l.trim())) ?? "")![0]);

  await page.getByRole("link", { name: "Stock summary" }).last().click();
  await expect(page).toHaveURL(/\/stock\?period=7d/);
  await expect(page.getByRole("heading", { name: "Stock summary", level: 1 })).toBeVisible();
  const total = page.locator("tfoot tr");
  await expect(total.locator("td").nth(3)).toHaveText(String(onDashboard));

  // Filtering by workshop narrows the table to that workshop's garment types.
  await page.getByRole("link", { name: "Duvets, curtains & carpets" }).click();
  await expect(page).toHaveURL(/workshop=/);
  await expect(page.locator("tbody")).toContainText("Carpet");
  await expect(page.locator("tbody")).not.toContainText("Shirt");
});

test("owner backs up, changes data, and restores the backup", async ({ page }) => {
  await loginOwner(page);
  await page.goto("/settings?tab=backups");
  await page.getByRole("button", { name: "Back up now" }).click();
  await expect(page.getByText("Backup created.")).toBeVisible();
  const newest = page.locator("[role=tabpanel][data-state=active] tbody tr").first();
  await expect(newest).toContainText("Manual");

  // Change something after the backup: a new expense category.
  await page.getByRole("tab", { name: "Expense categories" }).click();
  const add = page.locator("[role=tabpanel][data-state=active] section").last();
  const inputs = add.locator("input[type=text], input:not([type])");
  await inputs.nth(0).fill("فحص الاسترجاع");
  await inputs.nth(1).fill("Test restauration");
  await inputs.nth(2).fill("Restore check");
  await add.getByRole("button", { name: "Add" }).click();
  await expect(page.getByRole("heading", { name: "Restore check" })).toBeVisible();

  // Restore the manual backup: the category must be gone, and a safety backup listed.
  await page.getByRole("tab", { name: "Backups" }).click();
  const manual = page.locator("[role=tabpanel][data-state=active] tbody tr", { hasText: "Manual" }).first();
  await manual.getByRole("button", { name: "Restore" }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog.getByRole("button", { name: "Restore" })).toBeDisabled();
  await dialog.getByText("I understand, restore this backup").click();
  await dialog.getByRole("button", { name: "Restore" }).click();
  await expect(page.getByText("Backup restored.")).toBeVisible({ timeout: 60_000 });
  await expect(page.locator("[role=tabpanel][data-state=active] tbody")).toContainText("Before a restore");

  await page.getByRole("tab", { name: "Expense categories" }).click();
  await expect(page.getByRole("heading", { name: "Restore check" })).toHaveCount(0);
});

test("business client: automatic discount, on-account order, monthly invoice paid by transfer", async ({ page }) => {
  await loginOwner(page);
  await page.goto("/customers?type=business");
  await page.getByRole("link", { name: "Hôtel Demo" }).click();
  await expect(page.getByText("15%")).toBeVisible();

  // New order from the customer page: reception opens with the client already chosen.
  await page.locator("main").getByRole("link", { name: "New order" }).click();
  await expect(page).toHaveURL(/\/reception\?customer=/);
  await expect(page.getByText(/Business client: paid on the monthly invoice/)).toBeVisible();
  await page.getByRole("button", { name: /^Shirt/ }).first().click();
  await page.locator("ol > li").first().getByRole("button", { name: /Choose a colour/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "White", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Done" }).click();
  await page.getByText("Garments inspected: no remarks").click();
  await expect(page.getByText("2.550", { exact: true })).toBeVisible(); // 3.000 − 15%
  await page.getByRole("button", { name: "Save & print" }).click();
  await expect(page).toHaveURL(/\/orders\/.+\?new=1/);

  // Monthly invoice for the current month.
  await page.goto("/invoices");
  await page.getByLabel("Client").selectOption({ label: "Hôtel Demo" });
  await page.getByRole("button", { name: "Show orders" }).click();
  await expect(page.getByText(/3 orders, total/)).toBeVisible();
  await page.getByRole("button", { name: "Create invoice" }).click();
  await expect(page).toHaveURL(/\/invoices\/[0-9a-f-]{36}$/);
  await expect(page.getByText("Net to pay")).toBeVisible();
  await expect(page.getByText("Stamp duty")).toBeVisible();
  await page.getByRole("button", { name: "Bank transfer" }).click();
  await page.getByRole("button", { name: "Mark as paid" }).click();
  await expect(page.getByText("Payment recorded.")).toBeVisible();
  await expect(page.locator("main").getByText("Paid", { exact: true }).first()).toBeVisible();

  // Its orders are now paid: nothing unpaid left for this client.
  await page.goto("/orders?q=71000011&unpaid=1");
  await expect(page.getByText("No orders.")).toBeVisible();
});

test("supplies: a purchase adds stock and the expense; using more than the stock is refused", async ({ page }) => {
  await loginOwner(page);
  await page.goto("/supplies");
  const row = page.locator("tbody tr", { hasText: "Assouplissant" });
  await expect(row.getByText("Low")).toBeVisible();

  await row.getByRole("button", { name: "Purchase" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel(/Quantity/).fill("10");
  await dialog.getByLabel(/Cost/).fill("25");
  await dialog.getByRole("button", { name: "Purchase" }).click();
  await expect(row.locator("td").nth(1)).toContainText("13");
  await expect(row.getByText("OK")).toBeVisible();

  await page.goto("/expenses");
  await expect(page.getByText("Assouplissant: 10 L")).toBeVisible();

  await page.goto("/supplies");
  await row.getByRole("button", { name: "Use" }).click();
  await page.getByRole("dialog").getByLabel(/Quantity/).fill("100");
  await page.getByRole("dialog").getByRole("button", { name: "Use" }).click();
  await expect(page.getByText("That is more than what is in stock.")).toBeVisible();
});

test("orders list filters by unpaid and finds a customer by phone", async ({ page }) => {
  await loginPin(page, "Sami", "1111", /\/reception/);
  await page.goto("/orders?unpaid=1");
  await expect(page.locator("tfoot")).toContainText(/orders?/);
  await page.goto("/orders");
  await page.getByLabel("Search").fill("20000001");
  await page.getByRole("button", { name: "Filter" }).click();
  await expect(page).toHaveURL(/q=20000001/);
  await expect(page.locator("tbody tr").first()).toContainText("20000001");
});

test("delivery: a pickup is requested, the driver fetches it, and the new order carries the fee", async ({ page }) => {
  await loginPin(page, "Sami", "1111", /\/reception/);
  await page.goto("/deliveries");
  await page.getByRole("button", { name: "Request a pickup" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Find the customer").fill("20000001");
  await dialog.locator("ul button").first().click();
  await dialog.getByLabel("Address").fill("1 Rue Test, Tunis");
  await dialog.getByRole("button", { name: "Save request" }).click();
  await expect(page.locator("li", { hasText: "1 Rue Test, Tunis" })).toBeVisible();
  await logout(page);

  // The driver sees only deliveries and cannot open the dashboard.
  await loginPin(page, "Karim", "5555", /\/deliveries/);
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/deliveries/);
  await page.locator("li", { hasText: "1 Rue Test, Tunis" }).getByRole("button", { name: "Picked up" }).click();
  await expect(page.locator("li", { hasText: "1 Rue Test, Tunis" }).getByText("Done")).toHaveCount(0);
  await logout(page);

  await loginPin(page, "Sami", "1111", /\/reception/);
  await page.goto("/deliveries");
  await page.locator("li", { hasText: "1 Rue Test, Tunis" }).getByRole("link", { name: "Create the order" }).click();
  await expect(page.getByText(/This order comes from a pickup/)).toBeVisible();
});

test("delivery: the driver brings a ready order back and takes the balance in cash", async ({ page }) => {
  await loginPin(page, "Karim", "5555", /\/deliveries/);
  const card = page.locator("li", { hasText: "5 Rue Ibn Khaldoun" });
  await expect(card.getByText(/To collect/)).toContainText("3.000");
  await card.getByRole("button", { name: /Delivered · .*3\.000.* in cash/ }).click();
  await expect(page.locator("li", { hasText: "5 Rue Ibn Khaldoun" })).toHaveCount(1);
  await expect(page.getByText("Recently done")).toBeVisible();
});

test("photos: a garment photo is added at reception, shown on the order, and can be removed", async ({ page }) => {
  await loginPin(page, "Sami", "1111", /\/reception/);
  await page.goto("/reception");
  await page.getByLabel("Customer phone or name").fill(`2${String(Date.now()).slice(-7)}`);
  await page.getByPlaceholder("New customer's name").fill("Photo Test");
  await page.getByRole("button", { name: "Add customer" }).click();
  await page.getByRole("button", { name: /^Shirt/ }).first().click();
  await page.locator("ol > li").first().getByRole("button", { name: /Choose a colour/ }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "White", exact: true }).click();
  await dialog.locator("input[type=file]").setInputFiles("e2e/fixtures/garment.jpg");
  await expect(dialog.getByRole("img", { name: "Garment photo at intake" })).toBeVisible();
  await dialog.getByRole("button", { name: "Done" }).click();
  await page.getByText("Garments inspected: no remarks").click();
  await page.getByRole("button", { name: "Save & print" }).click();
  await expect(page).toHaveURL(/\/orders\/.+\?new=1/);

  const photo = page.getByRole("img", { name: "Garment photo at intake" });
  await expect(photo).toBeVisible();
  // The image really loads from the protected route (a broken image has no width).
  await expect.poll(() => photo.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);

  await page.getByRole("button", { name: "Remove" }).click();
  await expect(photo).toHaveCount(0);
});

test("capacity: reception is warned when a day is over the limit", async ({ page }) => {
  await loginOwner(page);
  await page.goto("/settings");
  const cap = page.getByLabel("Daily capacity (garments)");
  await expect(cap).toHaveValue("30");
  await cap.fill("1");
  await expect(cap).toHaveValue("1");
  await page.getByRole("button", { name: "Save" }).first().click();
  await expect(page.getByText("Saved.")).toBeVisible();

  await page.goto("/reception");
  await page.getByLabel("Customer phone or name").fill(`2${String(Date.now()).slice(-7)}`);
  await page.getByPlaceholder("New customer's name").fill("Busy Day");
  await page.getByRole("button", { name: "Add customer" }).click();
  await page.getByRole("button", { name: /^Shirt/ }).first().click();
  await page.getByRole("button", { name: /^Trousers/ }).first().click();
  await expect(page.getByText(/Busy day:/)).toBeVisible();

  await page.goto("/settings");
  await page.getByLabel("Daily capacity (garments)").fill("0");
  await page.getByRole("button", { name: "Save" }).first().click();
  await expect(page.getByText("Saved.")).toBeVisible();
});

test("the app can be installed: manifest is public and the driver page explains how", async ({ page, request }) => {
  const res = await request.get("/manifest.webmanifest");
  expect(res.ok()).toBe(true);
  const m = await res.json();
  expect(m.start_url).toBe("/");
  expect(m.icons.length).toBeGreaterThan(0);
  expect((await request.get(m.icons[0].src)).ok()).toBe(true);

  await loginPin(page, "Karim", "5555", /\/deliveries/);
  await expect(page.getByText(/Add to Home screen/)).toBeVisible();
});

test("reminders: ready orders get a WhatsApp message link and the owner-only PIN login is gone", async ({ page }) => {
  await loginPin(page, "Sami", "1111", /\/reception/);
  await page.goto("/reminders");
  await expect(page.getByRole("heading", { name: /Ready, not collected yet/ })).toBeVisible();
  const link = page.getByRole("link", { name: /Send pickup reminder|Tell the customer it is ready/ }).first();
  await expect(link).toHaveAttribute("href", /^https:\/\/wa\.me\//);
  await expect(page.getByRole("heading", { name: /Unpaid after pickup/ })).toBeVisible();
  await logout(page);

  // Owner and manager use a password only: they are not offered on the PIN screen.
  await expect(page.getByRole("button", { name: /^Yasmine/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Sami/ })).toBeVisible();
});
