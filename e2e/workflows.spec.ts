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
  // A click landing before hydration is lost under load: retry until the dialog is open.
  await expect(async () => {
    await page.getByRole("button", { name: "Resolve" }).click();
    await expect(page.getByRole("dialog")).toBeVisible({ timeout: 1000 });
  }).toPass();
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
  await page.getByRole("dialog").getByRole("button", { name: "Count at the shop instead" }).click();
  await expect(page.locator("li", { hasText: "1 Rue Test, Tunis" }).getByRole("button", { name: "Picked up" })).toHaveCount(0);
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
  // The staff app opens on the sign-in; customers' home-screen icon opens the customer side.
  expect(m.start_url).toBe("/login");
  expect(m.icons.length).toBeGreaterThan(0);
  expect((await request.get(m.icons[0].src)).ok()).toBe(true);
  const customer = await (await request.get("/client.webmanifest")).json();
  expect(customer.start_url).toBe("/client");

  await loginPin(page, "Karim", "5555", /\/deliveries/);
  await expect(page.getByText(/Add to Home screen/)).toBeVisible();
});

test("reminders: ready orders get a WhatsApp message link and the owner is on the PIN screen", async ({ page }) => {
  await loginPin(page, "Sami", "1111", /\/reception/);
  await page.goto("/reminders");
  await expect(page.getByRole("heading", { name: /Ready, not collected yet/ })).toBeVisible();
  const link = page.getByRole("link", { name: /Send pickup reminder|Tell the customer it is ready/ }).first();
  await expect(link).toHaveAttribute("href", /^https:\/\/wa\.me\//);
  await expect(page.getByRole("heading", { name: /Unpaid after pickup/ })).toBeVisible();
  await logout(page);

  // The owner can also sign in with her PIN.
  await expect(page.getByRole("button", { name: /^Nour/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Sami/ })).toBeVisible();
  await loginPin(page, "Nour", "9999", /\/dashboard/);
});

test("loyalty, labels, debts and the daily report", async ({ page }) => {
  await loginOwner(page);
  // A reward costs 1 point here so one small payment is enough.
  await page.goto("/settings?tab=loyalty");
  await page.getByLabel("Points for one reward").fill("1");
  await page.getByLabel("Reward value (discount)").fill("0.500");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Saved.", { exact: true }).first()).toBeVisible();

  const number = await createOrder(page, ["Shirt"]);
  const orderUrl = page.url().replace(/\?.*$/, "");
  await page.getByLabel("Amount").fill("1");
  await page.getByRole("button", { name: "Take payment" }).click();
  await expect(page.getByText("Payment recorded.")).toBeVisible();
  await page.getByRole("button", { name: /Use a reward/ }).click();
  await expect(page.getByText("Reward used: −0.500 on this order.")).toBeVisible();
  await expect(page.getByRole("main").getByText("Discount", { exact: true }).first()).toBeVisible();

  // One label per garment, with its code.
  await page.goto(orderUrl.replace("/orders/", "/print/labels/"));
  await expect(page.getByText(`${number}-01`, { exact: true })).toBeVisible();

  // The unpaid order shows under "All unpaid" debts.
  await page.goto("/debts?all=1");
  await expect(page.getByRole("link", { name: new RegExp(`#${number}`) })).toBeVisible();

  await page.goto("/reports/day");
  await expect(page.getByRole("heading", { name: "Daily report" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Send on WhatsApp" })).toHaveAttribute("href", /^https:\/\/wa\.me\/\?text=/);

  await page.goto("/settings?tab=loyalty");
  await page.getByLabel("Points for one reward").fill("100");
  await page.getByLabel("Reward value (discount)").fill("5.000");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Saved.", { exact: true }).first()).toBeVisible();
});

test("prepaid packs: sold on the customer page, used at reception, shown to the customer, cancelled only before use", async ({ page }) => {
  await loginOwner(page);
  // A fresh customer with one order, so they have a customer page.
  await createOrder(page, ["Trousers"]);
  const customerName = page.getByRole("link", { name: "Smoke Test" });
  await customerName.click();
  await expect(page).toHaveURL(/\/customers\/[0-9a-f-]{36}$/);

  // Sell the 10-shirt pack, paid in cash.
  await page.getByRole("button", { name: "Sell a pack" }).click();
  await page.getByRole("radio", { name: /10-shirt pack/ }).click();
  await page.getByRole("button", { name: "Sell and take 25.000" }).click();
  await expect(page.getByText("Pack sold: 10-shirt pack")).toBeVisible();
  await expect(page.getByText("10 of 10 left")).toBeVisible();

  // At reception the pack pays for the shirts; the trousers are charged.
  await page.getByRole("main").getByRole("link", { name: "New order" }).click();
  await expect(page.getByText("10 of 10 left")).toBeVisible();
  await page.getByRole("button", { name: /^Shirt/ }).first().click();
  await page.getByRole("button", { name: /^Shirt/ }).first().click();
  await page.getByRole("button", { name: /^Trousers/ }).first().click();
  await expect(page.getByText("2 garments on this order")).toBeVisible();
  const lines = page.locator("ol > li");
  await expect(lines.nth(0).getByText("Pack", { exact: true })).toBeVisible();
  await expect(lines.nth(2).getByText("Pack", { exact: true })).toHaveCount(0);
  const trousers = (await lines.nth(2).locator("bdi.font-semibold").innerText()).trim();
  for (let i = 0; i < 3; i++) {
    await lines.nth(i).getByRole("button", { name: /Choose a colour/ }).click();
    await page.getByRole("dialog").getByRole("button", { name: "White", exact: true }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Done" }).click();
  }
  // Only the trousers are paid for.
  await expect(page.getByText("Total", { exact: true }).locator("xpath=..")).toContainText(trousers);
  await page.getByText("Garments inspected: no remarks").click();
  await page.getByRole("button", { name: "Save & print" }).click();
  await expect(page).toHaveURL(/\/orders\/.+\?new=1/);
  await expect(page.locator("li").filter({ hasText: "Pack" }).getByText("Pack", { exact: true })).toHaveCount(2);

  // The customer sees what is left on the tracking page.
  const wa = await page.locator('a[href^="https://wa.me/"]').first().getAttribute("href");
  const token = /\/t\/([0-9a-f-]{36})/.exec(decodeURIComponent(wa!))![1];
  await page.goto(`/t/${token}`);
  await expect(page.getByText(/Your pack “10-shirt pack”: 8 of 10 garments left/)).toBeVisible();

  // A used pack can't be cancelled; a new one sold by mistake can, with a refund.
  await page.goBack();
  await page.getByRole("link", { name: "Smoke Test" }).click();
  await expect(page.getByText("8 of 10 left")).toBeVisible();
  await expect(page.getByRole("button", { name: "Cancel and refund" })).toHaveCount(0);
  await page.getByRole("button", { name: "Sell a pack" }).click();
  await page.getByRole("radio", { name: /Monthly subscription/ }).click();
  await page.getByRole("button", { name: "Sell and take 90.000" }).click();
  await expect(page.getByText("30 of 30 left")).toBeVisible();
  await page.getByRole("button", { name: "Cancel and refund" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Cancel the pack" }).click();
  await expect(page.getByText("Pack cancelled and refunded.")).toBeVisible();
  await expect(page.getByText("Cancelled", { exact: true })).toBeVisible();
});

test("customer page: staff send the link, the customer books a pickup by choosing clothes, reception starts with them", async ({ page, browser }) => {
  await loginPin(page, "Sami", "1111", /\/reception/);
  const number = await createOrder(page, ["Trousers"]);
  await page.getByRole("link", { name: "Smoke Test" }).click();
  await page.getByRole("button", { name: "Create the link" }).click();
  const wa = await page.getByRole("link", { name: "Send by WhatsApp" }).getAttribute("href");
  const url = /(\/c\/[0-9a-f-]{36})/.exec(decodeURIComponent(wa!))![1];

  // The customer, on their own phone with no account, sees their order moving.
  const phone = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await phone.context().addCookies([{ name: "locale", value: "en", url: "http://localhost:3000" }]);
  await phone.goto(url);
  await expect(phone.getByRole("heading", { name: "Hello Smoke" })).toBeVisible();
  await expect(phone.getByText(`Order #${number}`)).toBeVisible();
  await expect(phone.getByText("We're working on it")).toBeVisible();

  // They pick two shirts and book a pickup.
  await expect(async () => {
    await phone.getByRole("button", { name: "Pickup", exact: true }).click();
    await expect(phone.getByRole("heading", { name: "Book a pickup" })).toBeVisible({ timeout: 1000 });
  }).toPass();
  const more = phone.getByRole("button", { name: "One more Shirt", exact: true }).last();
  await more.click();
  await more.click();
  await expect(phone.getByText("2 pieces")).toBeVisible();
  await phone.getByRole("button", { name: "Continue" }).click();
  const address = `9 Rue du Portail ${Date.now()}, Tunis`;
  await phone.getByPlaceholder("Street, number, area").fill(address);
  await phone.getByRole("button", { name: "Request the pickup" }).click();
  await expect(phone.getByText("Pickup requested. The shop will call to confirm.")).toBeVisible();
  await expect(phone.getByText("Pickup at your door")).toBeVisible();
  await phone.close();

  // The shop sees it with the clothes listed, picks it up, and reception starts with those two shirts.
  await page.goto("/deliveries");
  const card = page.locator("li", { hasText: address });
  await expect(card.getByText("Booked online")).toBeVisible();
  await expect(card).toContainText("2× Shirt");
  await card.getByRole("button", { name: "Picked up" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Count at the shop instead" }).click();
  await page.locator("li", { hasText: address }).getByRole("link", { name: "Create the order" }).click();
  await expect(page.getByText(/This order comes from a pickup/)).toBeVisible();
  await expect(page.locator("ol > li")).toHaveCount(2);
});

test("older customers: a family contact gets the messages, a weekly pickup plans itself, and one tap books the driver", async ({ page, browser }) => {
  await loginPin(page, "Sami", "1111", /\/reception/);
  await createOrder(page, ["Shirt"]);
  await page.getByRole("link", { name: "Smoke Test" }).click();

  // A daughter who helps is saved on the customer.
  const familyPhone = `9${String(Date.now()).slice(-7)}`;
  await page.getByRole("button", { name: "Edit" }).click();
  await page.getByLabel("Their name").fill("Sonia");
  await page.getByLabel("Their phone").fill(familyPhone);
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Sonia:")).toBeVisible();
  await page.getByRole("button", { name: "Create the link" }).click();
  await expect(page.getByRole("link", { name: "Send to Sonia" })).toHaveAttribute("href", new RegExp(`^https://wa\.me/216${familyPhone}\?`));
  const wa = await page.getByRole("link", { name: "Send by WhatsApp" }).getAttribute("href");
  const url = /(\/c\/[0-9a-f-]{36})/.exec(decodeURIComponent(wa!))![1];

  // Every Monday morning, without anyone booking.
  const address = `3 Rue des Anciens ${Date.now()}, Tunis`;
  await page.getByRole("button", { name: "Set up a weekly pickup" }).click();
  await page.getByLabel("Address").fill(address);
  await page.getByRole("button", { name: "Save the weekly pickup" }).click();
  await expect(page.getByText("Every Monday, Morning")).toBeVisible();
  await page.goto("/deliveries");
  const weekly = page.locator("li", { hasText: address }).filter({ hasText: "Every week" });
  await expect(weekly).toHaveCount(1);
  await expect(weekly.getByText("No list: count the clothes with the customer at the door.")).toBeVisible();

  // On their phone: the weekly trip is shown, and the big button books the driver for tomorrow.
  const phone = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await phone.context().addCookies([{ name: "locale", value: "en", url: "http://localhost:3000" }]);
  await phone.goto(url);
  await expect(phone.getByText("Weekly pickup at your door")).toBeVisible();
  await expect(async () => {
    await phone.getByRole("button", { name: "Come pick up my clothes" }).click();
    await expect(phone.getByRole("alertdialog")).toBeVisible({ timeout: 1000 });
  }).toPass();
  await expect(phone.getByRole("alertdialog")).toContainText(address);
  await phone.getByRole("button", { name: "Yes, come" }).click();
  await expect(phone.getByText("Done! The driver comes tomorrow morning.")).toBeVisible();
  await expect(phone.getByRole("button", { name: "Come pick up my clothes" })).toHaveCount(0);
  await expect(phone.getByText("Pickup at your door", { exact: true })).toBeVisible();
  await phone.getByRole("button", { name: "Account", exact: true }).click();
  await expect(phone.getByText("Every Monday, Morning: we come to your door.")).toBeVisible();
  await phone.close();

  // The shop sees both trips; stopping the weekly pickup takes its trip off the list.
  await page.reload();
  await expect(page.locator("li", { hasText: address }).filter({ hasText: "Booked online" })).toHaveCount(1);
  await page.goBack();
  await page.getByRole("button", { name: "Stop" }).click();
  await expect(page.getByText("Weekly pickup stopped.")).toBeVisible();
  await page.goto("/deliveries");
  await expect(page.locator("li", { hasText: address }).filter({ hasText: "Every week" })).toHaveCount(0);
  await expect(page.locator("li", { hasText: address })).toHaveCount(1);
});

test("shop home page: visitors get the customer side, open their space with phone + ticket, and new people book a pickup", async ({ page, browser }) => {
  // A regular customer with one order.
  const phone = `5${String(Date.now()).slice(-7)}`;
  await loginPin(page, "Sami", "1111", /\/reception/);
  const number = await createOrder(page, ["Shirt"], phone);
  await logout(page);
  // Signed out, even the shop's device gets the customer side at the main address; staff use /login.
  await page.goto("/");
  await expect(page).toHaveURL(/\/client$/);

  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.addCookies([{ name: "locale", value: "en", url: "http://localhost:3000" }]);
  const visitor = await ctx.newPage();
  await visitor.goto("/");
  await expect(visitor).toHaveURL(/\/client$/);
  await expect(visitor.getByRole("heading", { name: "Clean clothes, without leaving home" })).toBeVisible();
  await expect(visitor.getByRole("link", { name: /staff|login/i })).toHaveCount(0);
  // A stranger who types /login sees no staff names or PIN pad, only the owner's sign-in.
  await visitor.goto("/login");
  await expect(visitor.getByRole("textbox", { name: "Email" })).toBeVisible();
  await expect(visitor.getByRole("button", { name: /^Sami/ })).toHaveCount(0);
  await expect(visitor.getByRole("tab", { name: "Owner" })).toHaveCount(0);
  await visitor.goto("/");

  // The start page is three big choices. "Where is my order?" opens their page with phone + ticket number only.
  await expect(async () => {
    await visitor.getByRole("button", { name: /Where is my order\?/ }).click({ timeout: 1000 });
    await expect(visitor.getByRole("heading", { name: "Where is my order?" })).toBeVisible({ timeout: 1000 });
  }).toPass();
  await visitor.getByLabel("Phone number").fill(phone);
  await visitor.getByLabel("Ticket number").fill("999999");
  await visitor.getByRole("button", { name: "Show my orders" }).click();
  await expect(visitor.getByText("We could not find this phone with this ticket number.", { exact: false })).toBeVisible();
  await visitor.getByLabel("Ticket number").fill(String(number));
  await visitor.getByRole("button", { name: "Show my orders" }).click();
  await expect(visitor).toHaveURL(/\/c\/[0-9a-f-]{36}$/);
  await expect(visitor.getByText(`Order #${number}`)).toBeVisible();
  // The phone remembers it.
  await visitor.goto("/");
  await expect(visitor).toHaveURL(/\/c\/[0-9a-f-]{36}$/);
  await expect(async () => {
    await visitor.getByRole("button", { name: "Account", exact: true }).click();
    await expect(visitor.getByRole("button", { name: /Not you\?/ })).toBeVisible({ timeout: 1000 });
  }).toPass();
  await visitor.getByRole("button", { name: /Not you\?/ }).click();
  await expect(visitor).toHaveURL(/\/client$/);

  // Asking for the driver is one question per screen; the clothes step can be skipped.
  const next = () => visitor.getByRole("button", { name: "Continue", exact: true }).click();
  const answer = async (name: string, tel: string, address: string) => {
    await expect(async () => {
      await visitor.getByRole("button", { name: /^Ask the driver to come/ }).click({ timeout: 1000 });
      await expect(visitor.getByRole("heading", { name: "Who are you?" })).toBeVisible({ timeout: 1000 });
    }).toPass();
    await visitor.getByLabel("Your name").fill(name);
    await visitor.getByLabel("Phone number").fill(tel);
    await next();
    await visitor.getByLabel("Address").fill(address);
    await next();
    await expect(visitor.getByRole("heading", { name: "When should the driver come?" })).toBeVisible();
    await next();
    await expect(visitor.getByRole("heading", { name: "Which clothes?" })).toBeVisible();
  };

  // A known phone only gets a thank-you, never that customer's page.
  await answer("Someone", phone, "1 Rue Connue, Tunis");
  await visitor.getByRole("button", { name: /Skip, the driver will count/ }).click();
  await expect(visitor.getByText("The driver counts them with you")).toBeVisible();
  await visitor.getByRole("button", { name: /^Ask the driver to come/ }).click();
  await expect(visitor.getByText("Thank you!")).toBeVisible();
  await expect(visitor).not.toHaveURL(/\/c\//);
  await visitor.getByRole("button", { name: "Back to the start" }).click();
  await expect(visitor.getByRole("heading", { name: "What would you like to do?" })).toBeVisible();
  await expect(visitor).toHaveURL(/\/client$/);

  // Someone new chooses two shirts, fixes the address from the check screen, and lands on their own new page.
  const fresh = `9${String(Date.now()).slice(-7)}`;
  await answer("Fatma Ben Salah", fresh, "7 Rue Nouvelle");
  await visitor.getByRole("button", { name: "One more Shirt" }).first().click();
  await visitor.getByRole("button", { name: "One more Shirt" }).first().click();
  await visitor.getByRole("button", { name: "Continue with 2 pieces" }).click();
  await expect(visitor.getByRole("heading", { name: "Check and send" })).toBeVisible();
  await visitor.getByRole("button", { name: "Change" }).nth(1).click();
  await visitor.getByLabel("Address").fill("7 Rue Nouvelle, Tunis");
  await next();
  await next();
  await visitor.getByRole("button", { name: "Continue with 2 pieces" }).click();
  await expect(visitor.getByText("7 Rue Nouvelle, Tunis")).toBeVisible();
  await expect(visitor.getByText("2×")).toBeVisible();
  await visitor.getByRole("button", { name: /^Ask the driver to come/ }).click();
  await expect(visitor).toHaveURL(/\/c\/[0-9a-f-]{36}$/);
  await expect(visitor.getByRole("heading", { name: "Hello Fatma" })).toBeVisible();
  await expect(visitor.getByText("Pickup at your door", { exact: true })).toBeVisible();
  await ctx.close();

  // The shop sees both requests.
  await loginPin(page, "Sami", "1111", /\/reception/);
  await page.goto("/deliveries");
  await expect(page.locator("li", { hasText: "7 Rue Nouvelle, Tunis" }).getByText("Booked online")).toBeVisible();
  await expect(page.locator("li", { hasText: "1 Rue Connue, Tunis" }).getByText("Booked online")).toBeVisible();
});

test("owner hides a service from the customer price list", async ({ page, browser }) => {
  await loginOwner(page);
  const toggle = async (on: boolean) => {
    await page.goto("/settings?tab=services");
    const dry = page.locator("section", { has: page.getByRole("heading", { name: "Dry clean", exact: true }) });
    const sw = dry.getByRole("switch", { name: "Shown to customers" });
    // Click only when needed: a retried click would flip it back.
    await expect(async () => {
      if ((await sw.getAttribute("aria-checked")) !== String(on)) await sw.click({ timeout: 1000 });
      await expect(sw).toHaveAttribute("aria-checked", String(on), { timeout: 1000 });
    }).toPass();
    await dry.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Saved").first()).toBeVisible();
  };
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.addCookies([{ name: "locale", value: "en", url: "http://localhost:3000" }]);
  const visitor = await ctx.newPage();
  try {
    await toggle(false);
    await visitor.goto("/client?go=prices");
    await expect(visitor.getByRole("tab", { name: "Wash + iron" })).toBeVisible();
    await expect(visitor.getByRole("tab", { name: "Dry clean" })).toHaveCount(0);
  } finally {
    await toggle(true);
  }
  await visitor.reload();
  await expect(visitor.getByRole("tab", { name: "Dry clean" })).toBeVisible();
});

test("the driver counts at the door: the ticket is made, sent on WhatsApp, followed on the phone, and its QR is scanned at the counter", async ({ page, browser }) => {
  // A new customer books the driver from the shop's page and chooses two shirts.
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.addCookies([{ name: "locale", value: "en", url: "http://localhost:3000" }]);
  const phone = await ctx.newPage();
  const address = `3 Rue de la Porte ${Date.now()}, Tunis`;
  await phone.goto("/client");
  await expect(async () => {
    await phone.getByRole("button", { name: /^Ask the driver to come/ }).click({ timeout: 1000 });
    await expect(phone.getByRole("heading", { name: "Who are you?" })).toBeVisible({ timeout: 1000 });
  }).toPass();
  await phone.getByLabel("Your name").fill("Leila Door");
  await phone.getByLabel("Phone number").fill(`7${String(Date.now()).slice(-7)}`);
  await phone.getByRole("button", { name: "Continue", exact: true }).click();
  await phone.getByLabel("Address").fill(address);
  await phone.getByRole("button", { name: "Continue", exact: true }).click();
  await phone.getByRole("button", { name: "Continue", exact: true }).click();
  await phone.getByRole("button", { name: "One more Shirt" }).first().click();
  await phone.getByRole("button", { name: "One more Shirt" }).first().click();
  await phone.getByRole("button", { name: "Continue with 2 pieces" }).click();
  await phone.getByRole("button", { name: /^Ask the driver to come/ }).click();
  await expect(phone).toHaveURL(/\/c\/[0-9a-f-]{36}$/);
  const space = phone.url();

  // At the door the driver finds the list ready, adds the shirt she forgot, and makes the ticket.
  await loginPin(page, "Karim", "5555", /\/deliveries/);
  await page.locator("li", { hasText: address }).getByRole("button", { name: "Picked up" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Count the clothes with Leila Door" })).toBeVisible();
  await dialog.getByRole("button", { name: "One more Shirt" }).first().click();
  await dialog.getByRole("button", { name: "Make the ticket (3 pieces)" }).click();
  const title = await dialog.getByRole("heading", { name: /Ticket #\d+ is made/ }).innerText();
  const number = /#(\d+)/.exec(title)![1];
  const wa = decodeURIComponent((await dialog.getByRole("link", { name: "Send on WhatsApp" }).getAttribute("href"))!);
  expect(wa).toContain("wa.me");
  expect(wa).toContain(`#${number}`);
  const track = /(https?:\/\/\S+\/t\/[0-9a-f-]{36})/.exec(wa)![1];
  await dialog.getByRole("button", { name: "Done" }).click();
  await expect(page.locator("li", { hasText: address }).getByRole("link", { name: `#${number}` })).toBeVisible();
  await logout(page);

  // The customer sees the order on their page, and the WhatsApp link shows the ticket with its QR code.
  await phone.goto(space);
  await expect(phone.getByText(`Order #${number}`)).toBeVisible();
  await phone.goto(track);
  await expect(phone.getByRole("img", { name: "Your ticket" })).toBeVisible();
  await expect(phone.getByText("3 pieces")).toBeVisible();
  await ctx.close();

  // At the counter, scanning that QR (the tracking link) opens the order.
  await loginPin(page, "Sami", "1111", /\/reception/);
  await page.goto("/collect");
  await expect(async () => {
    await page.getByLabel("Order number, garment code or phone").fill(track);
    await page.getByLabel("Order number, garment code or phone").press("Enter");
    await expect(page).toHaveURL(/\/orders\/[0-9a-f-]{36}/, { timeout: 2000 });
  }).toPass();
  await expect(page.getByRole("heading", { name: new RegExp(`Order ${number}`) })).toBeVisible();
});
