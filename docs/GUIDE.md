# Laundry Manager: the complete guide

Everything the website does, who can use which part, how to run it, and how it is built.
It is up to date as of 4 December 2026 (branch `phase-1`).

---

## 1. What it is

A web app that runs a dry-cleaning and laundry shop (a *pressing*) from the counter to the customer's door. It covers:

- **Orders:** taking an order at the counter, printing a receipt and a label for every garment.
- **Workshop:** following each garment through washing, drying, ironing and checking.
- **Collection:** telling the customer it is ready, collecting the money, and handing the order over.
- **Money:** the cash register, expenses, supplies, debts, monthly invoices for business clients, and a daily report.
- **Customers:** a tracking page, loyalty points, prepaid packs and WhatsApp messages.
- **Team:** a points game that rewards the most active worker.

It works in **Arabic (right-to-left), French and English**, in light and dark mode, on a PC, a tablet or a phone. It can be installed like an app.

---

## 2. Starting it

| What | Command |
|---|---|
| Start the app (development) | `npx next dev -p 3001`, then open http://localhost:3001 (port 3000 is used by Remotion on this PC) |
| Reset the demo data | `npm run db:seed` |
| Back up the database now | `npm run db:backup` |
| Apply database changes after an update | `npm run db:deploy` |
| Production build / start | `npm run build`, then `npm run start` |

PostgreSQL 18 must be running. Its connection string is in `.env` (`DATABASE_URL`).

### Demo accounts (from the seed: change them in Settings › Staff before real use)

| Who | Role | How to sign in |
|---|---|---|
| Nour | Owner | "Owner" tab: `owner@example.com` / `Demo-Owner-2026!`, or PIN 9999 on the staff screen (the same PIN approves discounts) |
| Sami | Reception | PIN 1111 |
| Mouna | Worker (main laundry) | PIN 2222 |
| Hichem | Worker (main laundry, French) | PIN 3333 |
| Fethi | Worker (duvets, curtains and carpets workshop) | PIN 4444 |
| Karim | Driver | PIN 5555 |

**Sign-in rules:**
- Staff sign in at **`/login`** (the installed staff app opens there). The shop's main address is the customers' side.
- Staff and the owner tap their name and type a 4-digit PIN. The owner can also use email and password; managers use email and password only.
- **Staff names and PINs only show on the shop's own devices.** On a phone or computer nobody has signed in on, `/login` shows only the email and password form. The owner (or a manager) signs in there once, and from then on that device shows the staff list.
- A PIN session locks itself after 5 minutes without use, and the next person signs in.
- 5 wrong PINs lock that user for 5 minutes.

---

## 3. Who can do what

| Action | Owner | Manager | Reception | Worker | Driver |
|---|:-:|:-:|:-:|:-:|:-:|
| Dashboard, stock summary, daily report | ✓ | ✓ | | | |
| Take orders, customers, collect, reminders | ✓ | ✓ | ✓ | | |
| Take payments, see money, debts | ✓ | ✓ | ✓ | | |
| Change prices or give discounts | ✓ | ✓ | with a manager PIN | | |
| Move garments through the workshop, report problems | ✓ | ✓ | ✓ | ✓ | |
| Resolve problems (issues) | ✓ | ✓ | | | |
| Cash register | ✓ | ✓ | ✓ | | |
| Expenses, supplies, business invoices | ✓ | ✓ | | | |
| Request deliveries | ✓ | ✓ | ✓ | | |
| Do deliveries | ✓ | ✓ | ✓ | | ✓ |
| Team leaderboard | ✓ | ✓ | ✓* | ✓* | ✓* |
| Settings, undo history, collect on credit, bonus rules and awards | ✓ | | | | |

\* Only when the owner allows staff to see the board (Settings › Team bonus).

**Where each role lands after signing in:**
- Owner and manager: Dashboard
- Reception: New order
- Worker: Workshop
- Driver: Deliveries

**Where the rules are enforced.** The server checks every permission in every action, page and API (`src/lib/permissions.ts`). Hiding a button is never the only protection. Workers never receive prices.

---

## 4. The life of an order

```
Reception ──► Workshop stages ──► Ready on a rack ──► Customer told ──► Handed over & paid
  (ticket,      (wash → dry →       (rack slot,          (WhatsApp +        (or on credit /
   labels)       iron → check)       count check)         tracking link)      delivered home)
```

1. **Reception** (`/reception`).
   - Find or add the customer by phone.
   - Tap garment types and set each one's colour, service, notes and photos. Confirm the inspection.
   - Choose express if needed, check the due date, add delivery if needed, and pick the payment (now, deposit or later).
   - "Save & print" gives the order a number (e.g. **1004**) and every garment a code (**1004-01**, **1004-02**…). Multi-piece items such as suits get one code per piece.
   - The receipt prints with a QR code that opens the customer's tracking page.
2. **Labels.** "Labels" on the order prints one label per garment: a QR code, the big code, the garment, the service, the due date and any special care. Pin each label to its garment.
3. **Workshop** (`/workshop`).
   - Workers find the order: type the number or code, scan the label, or pick it from the board.
   - They move garments to the next stage. Each service has its own route, for example wash + iron: waiting → washing → drying → ironing → check.
   - A move can be undone for a short time. Problems (stain, damage, missing button…) put the garment on hold until a manager decides.
4. **Ready.** When every garment is at quality check, "Mark ready" asks for the garment count and a **rack slot** (e.g. B-14). The order is then ready.
5. **Tell the customer.** The "ready" WhatsApp message (with the tracking link) is one tap away. After 3 days, Reminders suggests a reminder.
6. **Collection.**
   - The customer comes in, and staff search the number or phone, or open the order from the **rack** on Find & collect.
   - Staff count the garments with the customer and take the balance.
   - Loyalty points can pay part of it.
   - With the owner's approval, the order can leave unpaid "on credit". It then appears in **Debts**.
7. **Or delivery.** A driver brings it back and takes the money at the door.

The order status follows its garments automatically: in progress, on hold, ready, collected. An order is **late** when its due date has passed and it is not ready.

---

## 5. Every page

### Main

**Dashboard** (`/dashboard`, owner and manager)
- **Banner:** a greeting, "New order" and "Find & collect" buttons, and a live washing-machine drum.
  - The water level shows the garments due today against the daily capacity.
  - The drum turns faster when more garments are being washed.
- **Period chips:** today, 7 days, 30 days, or custom dates.
- **Headline cards** (money collected, orders, active, ready) and compact cards with mini trend lines. Late and on-hold counts are shown as badges.
- **Charts and lists:**
  - revenue curve (collected vs billed)
  - garments in the shop (donut)
  - **busiest hours heatmap** (weekday × hour, last 8 weeks)
  - **monthly goal ring** (shown once a goal is set in Settings › Shop)
  - recent orders and popular services
  - payment methods and workshop load
  - collection rate and profit summary
  - garments received vs handed over
  - top garments and top customers
  - stock table and uncollected orders (with WhatsApp reminders)
  - garments by stage, open problems, turnaround per service, and an employee table
- Every chart has a "show as table" view. The data refreshes every 20 seconds.

**Stock summary** (`/stock`)
- Customers' garments counted per garment type: received, handed over, and in the shop now (waiting, in process, on hold, ready).
- Filter by period and workshop.

**Team** (`/team`): the "who is the most active?" game, see §7.

### Daily work

**New order** (`/reception`): see §4. Extra features:
- A **capacity gauge** shows how full the chosen due day already is. It turns orange near the limit and red past it.
- Business clients get their agreed discount automatically and pay by monthly invoice.
- A manual discount or price change needs a manager PIN and is written to the audit log.
- Up to 3 photos per garment.

**Find & collect** (`/collect`)
- A search box (number, garment code, paper ticket or phone; a camera scan button where supported).
- **The rack:** every ready order hangs on a rail with its rack slot on a tag, oldest first, with what is still owed. Orders waiting over 7 days are marked red.

**Reminders** (`/reminders`)
- Ready orders still in the shop, with a "ready" message first and a reminder after 3 days.
- Orders handed over unpaid, with a payment reminder.
- Each row shows the days waiting, the balance and the last message sent. Clicking the WhatsApp link logs it.

**All orders** (`/orders`)
- Search by name, phone or number. Filter by status, dates or "unpaid only", with totals for the filter.

**Customers** (`/customers`, `/customers/<id>`)
- Search and filter business clients.
- The customer page shows orders, total billed, balance, last visit, **loyalty points**, order history and invoices.
- Buttons: new order, request a pickup, edit.
- Business terms (discount %, tax ID) can only be changed by the owner or a manager.

**Deliveries** (`/deliveries`)
- **Pickups** fetch dirty clothes. **Returns** bring a ready order back.
- **"Picked up" = count at the door.** It opens a window with the clothes the customer chose online already filled in (or zero). The driver changes the numbers to what they actually take and presses **"Make the ticket"**:
  - the order is created on the spot: shop prices, the customer's prepaid packs, the trip fee, paid "later", due by the normal turnaround
  - then **"Send on WhatsApp"** opens WhatsApp with the shop's ticket message (order number, pieces, ready date, total) and the **tracking link**, in the customer's language; **"Send to <family>"** when the customer has a family contact
  - the order is on the customer's own page at once
  - colour and stains are not noted at the door; the labels and receipt show none until the shop prints them
  - **"Count at the shop instead"** keeps the old way: the trip is done and staff press "Create the order" later.
- The driver sees the address (opens a map), the phone (tap to call) and the amount to collect. Marking a return done also hands the order over.
- A fixed fee per trip is set in Settings › Shop.

**Workshop** (`/workshop`, `/workshop/<order>`)
- **Board:** tabs per stage with counts. Late orders show a red edge and **steam** over the "Late" pill.
- **Workbench** for one order:
  - Move one or all garments to the next stage. Moved rows slide away, the new stage pops in, and phones vibrate.
  - Undo, report a problem, add a note.
  - Mark ready with the rack slot; a bubble burst celebrates it.
- **Workshops:** workers tied to a workshop (e.g. carpets) only move their own workshop's garments. A "My station" setting warns if a garment's tag doesn't match the station.

**Cash** (`/cash`)
- Open the register with a starting amount. Cash payments add to it.
- Close it by entering the counted amount; the difference is shown before closing.

### Finance

**Daily report** (`/reports/day`, owner and manager). One shop day at a glance:
- money in (cash, card, transfer, cheque), expenses, net
- orders handed over unpaid
- orders received (pieces, billed) and handed over
- ready and late now (today only)
- the most active worker
- each register session (opening, expected, counted, difference)
- the expense list

**Buttons:**
- Previous/next day, or a date picker.
- **"Send on WhatsApp"** opens WhatsApp with the whole summary as text, to send to yourself or a partner.
- **Print.**

**Debts** (`/debts`, staff who can see money)
- Who owes the shop money, one row per customer, biggest debt first.
- Shows each customer's orders and how old the debt is (orange after 7 days, red after 30).
- Totals at the top: total owed, number of customers, amount owed over 30 days, oldest debt.
- **"Remind"** opens a polite WhatsApp message in the customer's language listing the amount and orders.
- **Two views:**
  - *Handed over unpaid*: the real debts.
  - *All unpaid*: also orders still in the shop, which are usually paid at pickup.
- Business clients are not listed here, because they pay by invoice.

**Invoices** (`/invoices`): monthly invoices for business clients (hotels, restaurants).
- One invoice per client per month, from that month's orders.
- Gap-free numbering, prices including 19% VAT (HT/TVA/TTC shown), timbre fiscal and both tax IDs.
- Printable A4 (`/print/invoice/<id>`).
- "Mark paid" by transfer, cheque, cash or card. An unpaid invoice can be cancelled.

**Expenses** (`/expenses`): add expenses by category, filtered by period.

**Supplies** (`/supplies`)
- Detergent, hangers, bags…
- A purchase adds stock and creates the expense in one step. Use cannot go below zero, and a count records the difference.
- Low items are flagged here and on the dashboard.

### Catalogue & team, System

**Settings** (`/settings`, owner only). Tabs:

| Tab | What you set |
|---|---|
| Shop | Name, phone, address, opening hours, tax ID, delivery fee, daily capacity, **monthly goal** |
| Staff | Add people, role, PIN or password, language, workshop, active |
| Workshops | Where garments are processed (e.g. main laundry, carpets) |
| Garments & prices | Garment types (3 languages, icon, multi-piece split, workshop) and price per service. Old orders keep their price |
| Services | Names, route of stages, price multiplier, order, active, shown to customers (off = still at reception, hidden from the customer price list and online pickups) |
| Expense categories | The list used on Expenses |
| Messages | WhatsApp templates (ticket, ready, reminder, payment) and the tracking/policy lines on the receipt, in 3 languages |
| Team bonus | Points per action, prize, week or month, whether staff see the board |
| Loyalty | On/off, points per dinar, points per reward, reward value |
| Packs | Prepaid packs and monthly subscriptions: names, price, number of garments, days valid, which garments and services they cover, on sale or not |
| Backups | Back up now, restore, the cloud copy status, and a "copy missing backups" button |

The sidebar links "Garments", "Workshops" and "Staff" open these tabs directly.

---

## 6. What the customer sees

**Receipt (80 mm)**
- Shop logo, name, phone and address; order number; due date; garments; money.
- **Loyalty points.**
- A **QR code to the tracking page**, the shop's tracking and policy lines, and opening hours.
- A workshop copy prints separately, one per workshop.

**Garment labels (80 mm):** a QR code and the code on each garment. They are for the shop, but customers may see them.

**Tracking page** (`/t/<secret>`), opened from the receipt QR or the WhatsApp link. No sign-in is needed.
- **Shows:**
  - a washing-machine porthole, the customer's first name and the order number
  - a big status card: in progress, ready, waiting on a check, or collected
  - the stage rail, due date, number of pieces, **loyalty points** and **what is left on their prepaid packs** (never prices)
  - the shop's hours and address, and Call / WhatsApp buttons
- **Their ticket on the phone:** while the order is not collected, a card shows the **ticket QR code** and the order number. At the counter, scanning it (or typing the link) in any search box opens the order, the same as the paper ticket's QR.
- **Language and theme:** it opens in the customer's language, with switchable language and theme.
- **Privacy:**
  - **It never shows prices, balances or other customers.**
  - The link is a random secret, separate from the order number, and the page is hidden from search engines.

**Shop home page for customers** (`/client`). Anyone who opens the shop's web address without being signed in as staff gets this page; nothing on the customer side links to the staff sign-in. A customer who adds it to their home screen gets an icon that opens the customer side, not the staff app.
- **Built for everyone, older people included:** the start page asks "What would you like to do?" and offers three big buttons. Each opens its own screen with a big Back button. Every screen has its own address (`?go=pickup&step=2`), so the phone's own Back button works too.
- **"Where is my order?":** phone number + the number of any of their tickets opens their customer page. Guesses are limited (8 per phone and 30 per connection every 15 minutes). The screen also shows Call and WhatsApp for people without a ticket.
- **"Ask the driver to come":** one question per screen, 5 steps:
  1. name and phone
  2. address and an optional note
  3. day and time
  4. clothes, **optional**: the same picker as the customer page, with an estimate. "Skip, the driver will count" moves on without a list.
  5. a check screen: each answer has a "Change" button, then the pickup fee and the send button.
  - A **new phone** becomes a new customer and lands on their own page.
  - A **known phone** only gets "Thank you, we will call you", and never sees that customer's page.
  - Requests appear on Deliveries as "Booked online", with the clothes list if one was chosen.
  - Limited to 3 per phone and 10 per connection each hour.
- **"See our prices":** the price list by service (the same prices as Settings › Garments; a service with "Shown to customers" off is left out).
- **Also on the start page:** the shop's hours, address, Call and WhatsApp.
- **Remembered phone:** once a customer opens their page (from this page or the WhatsApp link), the phone remembers it, and the shop's address opens straight on their page. "Not you? Leave this page on this phone" on the Account tab undoes that.

**Customer page** (`/c/<secret>`): the customer's own space on their phone, one per customer, with no sign-in.
- **Getting the link:** on the staff customer page, under **Customer page**, press **"Create the link"**, then **"Send by WhatsApp"** (the message is in the customer's language) or **"Copy link"**. **"New link"** replaces it if it was shared by mistake; the old link stops working.
- **Orders tab:**
  - a greeting with how many orders are in progress or ready, and a "Book a pickup" button
  - every current order with its status, stage rail, due date and what is left to pay (business clients see no balance: they pay by invoice); "Details" lists each garment and where it is
  - coming trips (pickups and deliveries), past orders
- **Pickup tab:**
  - the customer chooses a service, then taps + / − on each garment, with the shop's prices and a running estimate
  - then the address, the day (the next 7 days), the time of day (morning, afternoon, evening) and a note for the driver
  - the request lands on **Deliveries** marked **"Booked online"**, with the clothes listed, and a truck badge in the staff top bar counts them
  - one open request per customer; they can cancel it until the driver has done it
  - the driver finds that list filled in when they press "Picked up" (or, if they count at the shop, reception starts with it)
- **Account tab:** loyalty points, their weekly pickup day, prepaid packs, the shop's hours, address (opens Maps), Call and WhatsApp.
- **For older customers:**
  - **One big button, "Come pick up my clothes":** shown when the shop has their address. It asks once to confirm, then books the driver for tomorrow morning at that address, with no clothes to choose. Deliveries shows it with "No list: count the clothes at the door".
  - **Weekly pickup:** on the staff customer page, **Weekly pickup › Set up** picks a day, a time and an address. Each week's trip then appears on Deliveries by itself, marked **"Every week"**; the customer sees it and can skip a week by cancelling that trip. **Stop** ends it and takes the planned trip off the list. It does not stop the customer from booking an extra pickup.
  - **Family contact:** a son or daughter's name and phone, set in the customer's **Edit** form. The order page and Reminders then show a second WhatsApp button, **"Send to <name>"**, with the same message, and the Customer page box can send them the page link with a message written to them.
- **Privacy:** it shows this customer's own orders and amounts, so it is a different link from the per-order tracking page. It is hidden from search engines.

**WhatsApp messages.** Ticket, ready, reminder and payment reminder are written in the customer's language from the templates. The ready and reminder messages include the tracking link. Messages open in WhatsApp for staff to send; this is not automatic sending.

---

## 7. Special features

### Team bonus game: "who is the most active?" (`/team`)

- **Points for every action:**
  - moving a garment
  - registering an order
  - handing one over
  - finishing a delivery
  - taking a payment
  - sending a message
- **Defaults:** 1, 3, 2, 5, 1 and 1 points. Change them in Settings › Team bonus.
- **The page:**
  - a week or month view (this period or the previous one)
  - a prize banner and a **podium** for the top 3
  - **race lanes** for everyone, with a "you" badge
- **The header** shows your place and points, and the leader's name for the owner.
- **Owner extras:**
  - points broken down per action
  - a live activity feed
  - **"Award bonus"** for the leader, with amount and note. The server recounts the points and won't pay the same period twice.
  - the history of past bonuses
- The owner is not a player. Undone moves don't count.

### Loyalty points

- **Earning:** customers earn points on money they **pay**. The default is 1 point per dinar, and refunds take points back.
- **Using a reward:**
  - When a customer has enough points (default 100), staff press **"Use a reward"** on the order. That turns the points into a discount (default 5.000 DT) on what is still owed, capped at the balance.
  - Every use is recorded and written to the audit log.
- **Where points appear:** the order, the customer page, the receipt and the tracking page.
- **Exceptions:** business clients don't collect points.
- **Turn it off** or change the numbers in Settings › Loyalty.

### Prepaid packs and monthly subscriptions

- **What it is:** the customer pays in advance for a number of garments, for example "10 shirts for 25 DT" or "30 garments a month for 90 DT". The owner creates the packs in Settings › Packs: price, number of garments, days valid (0 = never expires), and which garments and services they cover (none chosen = all). A **monthly subscription** is simply a pack valid 30 days that the customer buys again each month.
- **Selling:** on the customer page, or at reception once the customer is chosen, press **"Sell a pack"**, choose it and take the money (cash or card). It is a normal payment: it lands in the cash drawer, the daily report, the dashboard and the customer's loyalty points on the day it is sold.
- **Using:** at reception, the customer's pack pays for every garment it covers, automatically. Those lines show **"Pack"** and cost nothing; only the express surcharge is still charged. One garment is taken off the pack per line (a 2-piece suit counts once). Packs that expire first are used first. Staff can switch the pack off for an order, or type a price on a line to charge it normally.
- **Where packs appear:** the customer page (what is left, bought on, valid until), reception, the order (each covered garment shows "Pack"), the receipt ("N garments paid by your pack") and the tracking page.
- **Renewals:** Reminders lists packs with 2 garments or fewer left, 5 days or fewer to go, or that ended in the last week, with a WhatsApp renewal message in the customer's language. A customer who already bought a new pack drops off the list.
- **Mistakes:** an owner or manager can **cancel** a pack that no garment has used yet. The money is refunded the same way it was paid. A pack already used can't be cancelled.
- **Rules kept by the database:** a pack can never pay for more garments than it holds, two orders can't spend the same garment, and a sold pack keeps the terms it was sold with even if the owner edits the plan later.

### Scanning

- **USB or Bluetooth scanners** work everywhere there is a search box. They type the code and press Enter, which opens the order or garment.
- **Ticket QR codes** (the paper receipt or the tracking page on the customer's phone) hold the tracking link; search boxes recognise it and open that order.
- **Camera scan:** on phones and tablets whose browser can read codes (Chrome on Android, recent Safari), the big search boxes show a **camera scan** button.

### Feel

- **Motion:**
  - page fades and sliding menu pills
  - bubbles, a sloshing porthole, a "drum" spinner while pages load
  - pop-ins and a bubble burst on "ready"
  - **all motion stops when the device asks for reduced motion**
- **Phones:** short vibrations on PIN keys, garment moves, saving an order and marking it ready.
- **Sound:** off by default. Switch it on in the account menu for a soft "bloop" and a "ding".
- **Dark mode** uses a calm charcoal palette.
- **Layout:**
  - On a PC: a sidebar plus a header with quick search (Ctrl K), your score, a bell for orders waiting, and the date.
  - On a phone: a bottom tab bar with "More".

---

## 8. Backups and the cloud copy

- **Nightly backup:** a full copy of the database is taken every night at **23:30** by Windows Task Scheduler (task "Blanchisserie nightly backup", running `scripts/backup.cmd`). Automatic backups are kept 30 days. Log: `backups/backup.log`.
- **Manual backup:** "Back up now" in Settings › Backups.
- **Restore:** "Restore" replaces everything with an earlier backup. It first takes a "before restore" backup, so a restore can itself be undone.
- **Photos** are stored in the database, so they are included.
- **Cloud copy:** every backup is also copied to `BACKUP_COPY_DIR`, for example a folder inside OneDrive or Google Drive.
  - **OneDrive must be signed in on this PC for the copies to reach the cloud.** Until then they only sit in that folder on the same disk.
  - Settings › Backups shows a cloud icon next to each copied backup, warns about missing ones, and has **"Copy missing backups"**.
- **Code backups:** git tags such as `backup-2026-12-03-before-v2`, and git bundles in `backups/`.

---

## 9. Configuration (`.env`)

| Variable | What it does |
|---|---|
| `DATABASE_URL` | PostgreSQL connection |
| `AUTH_SECRET`, `AUTH_TRUST_HOST` | Sign-in sessions (Auth.js) |
| `DEFAULT_TENANT_SLUG` | Which shop the customer pages and the sign-in show on a new device (`yasmine`) |
| `PG_BIN_DIR` | Folder with `pg_dump`/`pg_restore` (PostgreSQL 18 bin) |
| `BACKUP_DIR` | Where backups go (default `./backups`) |
| `BACKUP_COPY_DIR` | Second copy of every backup (USB drive or OneDrive/Google Drive folder) |
| `PUBLIC_URL` | **Set this once the shop has a real web address.** Tracking links and QR codes use it. Without it they use the address the app was opened on, which only works on the shop's own network |

---

## 10. How it is built (for developers)

**Stack:**
- Next.js 16 (App Router, Turbopack, server actions), React 19 (View Transitions), TypeScript
- Tailwind CSS 4 + shadcn/ui
- Prisma 7 + PostgreSQL 18
- Auth.js
- next-intl for ar/fr/en
- TanStack Query (dashboard, workshop board)
- Recharts, Zod, React Hook Form
- Vitest and Playwright for tests

**Folders:**

```
prisma/              schema.prisma, migrations/, seed.ts
src/app/(app)/       signed-in pages (one folder per menu item) + layout.tsx (menu, header)
src/app/api/         JSON routes: search, dashboard, workshop, capacity, customers, photos, auth
src/app/print/       ticket, labels, invoice print pages
src/app/t/[token]/   public tracking page
src/app/client/      shop home page for customers (where is my order, ask the driver, prices)
src/app/c/[token]/   customer page (orders, pickup booking, account)
src/lib/standing.ts  puts each weekly pickup's trip on the driver's list
src/app/login/       sign-in
src/actions/         server actions (orders, workshop, cash, team, loyalty, backup, settings…)
src/lib/             business rules and helpers (rules.ts, permissions.ts, bonus.ts, loyalty.ts, heat.ts, backup.ts…)
src/components/      shared UI (shell, tickets, QR, camera scan, motion/…)
messages/            ar.json, fr.json, en.json
tests/  e2e/         unit tests and end-to-end tests
docs/                this guide and the delivery reports
```

**Key rules in the code:**
- **Shops are separate.** Every table has `tenantId`, and `tenantDb()` adds it to every query automatically.
- **Server actions** go through `runAction(schema, permission, input, fn)`. It validates the input with Zod, checks the permission, and turns business errors (`RuleError`) into translated messages.
- **Money** is stored as `Decimal(10,3)` and calculated in whole millimes (integers), so there are no rounding errors.
- **Order numbers and invoice numbers** are gap-free (row-locked counter).
- **Prices are snapshotted** on each garment at intake, so later price changes never alter old orders.
- **Shop clock** is UTC+1 (Tunisia, no daylight saving) for "today", periods and the heatmap.
- **Sensitive actions are audited** (discounts, price changes, customer terms, backups, restores, bonus rules and awards, loyalty rules and rewards, pack plans, sales, uses and cancellations, customer page link resets, weekly pickups set and stopped).

**Main tables:**
- Shop and people: Tenant, Branch, User
- Customers and orders: Customer, Order, OrderItem, StageEvent, Issue, Note, GarmentPhoto
- Money: Payment, CashSession, Expense (+ categories), Invoice, SupplyItem/Movement
- Deliveries: Delivery
- Catalogue: GarmentType, Service, Price, Workshop
- Logs: NotificationLog, AuditLog
- Team and loyalty: BonusAward, LoyaltyRedemption
- Prepaid packs: PackPlan (what the shop sells), CustomerPack (what a customer bought); a Payment belongs to an order or a pack sale

**Checks** (all passing as of this guide):

```
npm run typecheck        # route types + TypeScript
npx eslint src tests e2e # lint (npm run lint also scans the untracked .agents/ folder)
npm test                 # 51 unit tests (rules, money, bonus, loyalty, packs, heatmap, order numbers…)
npx playwright test      # 27 end-to-end flows on a separate test database
```

---

## 11. Before going live, and known limits

**To do before real customers:**
1. Change every demo password and PIN (Settings › Staff).
2. Sign in to OneDrive on the shop PC so backups reach the cloud.
3. Put the app on https with a real address and set `PUBLIC_URL`, so tracking links work outside the shop.
4. Do one real test print of the receipt, labels and an invoice on the shop's printers.

**Known limits:**
- WhatsApp messages open for staff to send. There is no automatic sending (that needs the paid WhatsApp Business API).
- The sign-in lockout counter lives in server memory, and the manager PIN at reception is not rate-limited.
- Drivers all see all trips (no assignment), and there is no route planning.
- The tracking page does not refresh by itself.
- The heatmap always covers the last 8 weeks.
- iPhones ignore vibration.
- The time zone is fixed to Tunisia.
- Backups are not encrypted.
- The end-to-end tests use their own database, but the unit test for order numbers needs the test database to be migrated (`DATABASE_URL=…blanchisserie_test npx prisma migrate deploy`).

**More reports:**
- [V2-REPORT.md](V2-REPORT.md): team game, navigation, the 14 design ideas
- [PHASE1-REPORT.md](PHASE1-REPORT.md): the original build and business rules
- [DESIGN-PASS.md](DESIGN-PASS.md): the visual concept
