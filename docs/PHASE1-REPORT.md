# Phase 1 — delivery report

Spec: [blanchisserie-phase1.md](blanchisserie-phase1.md) · Setup and commands: [../README.md](../README.md)

All six milestones (M0–M6) are built in one pass, as requested, instead of stopping for approval after each one. Everything below was run on this machine (Windows 11, Node 26, PostgreSQL 18).

## 1. Status

| # | Milestone | Done when (spec) | Result |
| --- | --- | --- | --- |
| M0 | Inspect repo, plan | Plan approved | Repo was empty except the spec, so nothing to reuse or conflict with. The stack is the one in spec §3. |
| M1 | Foundation | Log in as each role, switch language/theme | Done. Covered by the Playwright test "owner signs in, switches language and theme" and PIN logins in the other tests. |
| M2 | Reception + numbering + printing | Create an order, print both tickets at 80 mm | Done. Covered by the test "reception creates an order and prints both tickets". Not tried on a physical 80 mm printer. |
| M3 | Workshop | Move an order from Waiting to Ready on a phone | Done. The end-to-end test does it at 390 × 844. |
| M4 | Find & collect, payments, cash | Collect, take payment, close the cash | Done. Collection with payment, and closing the register with a difference then reopening it, are both covered by e2e tests. |
| M5 | Dashboard, expenses, activity | All §7.6 reports show seed data | Done. Checked visually in ar/fr, light/dark, phone/desktop. |
| M6 | Settings, polish, smoke tests, README | New order → workshop → ready → collect passes end to end | Done. 8 Playwright tests pass. |

### Checks (last run)

| Check | Result |
| --- | --- |
| `npm run lint` | 0 errors, 0 warnings |
| `npm run typecheck` | clean |
| `npm test` (Vitest) | 28 / 28 pass: business rules, permission matrix, i18n completeness, 20 concurrent order numbers |
| `npm run test:e2e` (Playwright) | 8 / 8 pass: the 3 smoke flows, plus manager-PIN discount, issue → hold → owner resolve (with the station warning), register close/reopen, and 2 server-side permission checks |
| `npm run build` | passes |
| Phone width (390 px) | no horizontal scroll on any screen, in Arabic and French |
| Browser console | no errors on any screen |

## 2. What to try (about 10 minutes)

Run `npm run dev`, then go to http://localhost:3000.

1. **Reception (Sami, PIN 1111).** Type `2214` in the phone field. Amine shows up with a "ready orders waiting" badge. Pick him, tap Shirt twice and Suit once (that makes 4 garments, because a suit is a jacket plus trousers), choose a colour for each garment, tick "inspected, no remarks", then **Save & print**. The order page opens with both ticket copies, print buttons and a WhatsApp link.
2. **Price change.** On a garment, tap the pencil and change the price. The manager PIN field appears; the owner's PIN is `9999`. The change is written to the audit log and appears under "Price changes" in employee activity.
3. **Workshop (Mouna, PIN 2222), on a phone or a narrow window.** Open the order by number, use the "Move all … from … to …" buttons until Quality check, tap Undo in the toast within 10 s, then **mark ready** with rack slot `B-7` and the count confirmation. Set "My station" to Ironing and open an order that is not at ironing: you get the wrong-garment warning.
4. **Issue.** Report a problem on a garment. The order goes On hold and cannot be marked ready. Sign in as the owner and resolve it with Treat again, Return as is, or Compensate (with an optional refund).
5. **Collect (Sami).** Go to Find & collect, open the ready order, tick "I counted N garments", then use **Take X and hand over**.
6. **Cash.** Go to Cash, enter a counted amount and watch the difference preview, then close the register.
7. **Owner (email/password).** Change the dashboard period, open the "Show as table" view under the revenue chart, send a WhatsApp reminder for an uncollected order, add an expense, then go to Settings and change a price. Old orders keep their price.
8. Switch language (العربية / Français / English) and theme from the top bar. Leave a PIN session idle for 5 minutes and the device locks.

## 3. Business rules (spec §6): where they live

| Rule | Implementation | Tests |
| --- | --- | --- |
| 1 Order numbers | `allocateOrderNumber` in `src/lib/order-number.ts`: `UPDATE … RETURNING` inside the order's transaction | 20 concurrent creations are unique and gap-free; a rolled-back order doesn't use up a number |
| 2 Garment codes, quantity, multi-piece | `garmentCode`, `splitByShares` in `rules.ts`; `createOrder` creates one item per piece, linked by `setGroup` | unit + e2e (suit → `-02`, `-03`) |
| 3 Price snapshot, overrides | `itemPriceMillimes`; manager PIN check and AuditLog in `createOrder` | unit + e2e (wrong PIN rejected, right PIN accepted) |
| 4 Inspection | `inspectionOk`, checked on the client and the server | unit |
| 5 Due date | `defaultDueAt`; editable on the form | unit |
| 6 Stage moves | `assertMoveAllowed` plus a conditional update in `moveItems` | unit |
| 7 Undo / revert | `canUndo`, `undoMoves` (reverting READY reverts the whole order) | unit |
| 8 Ready gate | `canMarkReady`, `normalizeRackSlot`, `markReady` (count must match) | unit + e2e |
| 9 Issues | `reportIssue`, `resolveIssue` (retry → first processing stage) | unit (gate) + e2e (hold blocks ready, owner retry) |
| 10 Collection | `collectOrder`: only READY orders, guarded against double hand-over, balance paid or owner credit | e2e |
| 11 Search | `parseSearch` + `/api/search` | unit |
| 12 Phones, WhatsApp | `normalizePhone`, `whatsappLink`, per-language templates | unit + e2e (`wa.me/216…`) |
| 13 Derived status, LATE | `deriveStatus`, `isLate`; `Order.status` is a cached copy recomputed on every change | unit |
| 14 Money | `Decimal(10,3)` in the DB; arithmetic in integer millimes | unit |

Permissions (spec §4) are checked on the server in every action (`runAction`), page (`requirePage`) and API route (`requireApi`). Workers never receive prices: the workshop screens and `/api/search` don't select money fields, and an e2e test checks this.

## 4. Decisions and changes from the spec

Each item is small, but you should know about it.

- **Schema additions.** These were needed by the screens but missing from §5: `Order.discount`, `Order.credit` (balance owed after an owner-approved collection), `Tenant.messages` (WhatsApp templates, plus the ticket's tracking and policy lines in 3 languages), `Service.sortOrder/active` and `ExpenseCategory.active`. Refunds are `Payment` rows with a negative amount.
- **Next.js 16 `cacheComponents` is turned off.** Every screen is per-user and live. With it on, every cookie read (including the RTL `dir` on `<html>`) would need a Suspense boundary. Rendering is fully dynamic, as in Next 15.
- **Locale lives in a cookie, not the URL** (`/reception`, not `/ar/reception`). Signing in applies the user's saved language, which is useful on shared devices. Changing language is saved to the user's profile.
- **Shared-device tenant.** The PIN screen lists the staff of the shop this device last signed into, otherwise `DEFAULT_TENANT_SLUG`. A second shop would sign in as its owner once per device.
- **Forms.** React Hook Form + Zod is used for the cash, expense and settings forms. The new-order screen is a chip-driven state machine, so it uses plain React state, but it validates with the same shared Zod schema the server uses.
- **Number formatting.** Arabic uses Latin digits, as is usual in Tunisia. Dates use the `ar-TN` / `fr-TN` / `en-GB` formats in the Africa/Tunis time zone.
- **Order codes** (`1001-03`), phone numbers, rack slots and money are always rendered left-to-right inside Arabic text.
- **Charts.** The two revenue series (cash/card) use a colour pair checked for colour-blind separation and contrast in both themes. Each chart has a "show as table" view.
- **Vitest runs with `pool: "vmThreads"`.** On Windows, when the drive letter casing differs (`c:\` vs `C:\`), Vitest's default pools load the library twice. Vitest 5.1 also shipped without its runner package, so the project pins Vitest 4.1.

## 4b. Added after delivery: separate workshops

Asked for after Phase 1: clothes are washed at the laundry, duvets/curtains/carpets at another workshop.

- New `Workshop` table (names in 3 languages, active), managed in **Settings → Workshops**.
- `GarmentType.workshopId` (required) decides where items go; `OrderItem.workshopId` is a snapshot taken at intake, like the price, so changing settings never moves work in progress. `User.workshopId` (optional, workers only) limits a worker to one workshop.
- The migration creates one "Main laundry" workshop per shop and attaches every existing garment type and item to it.
- Board counts and lists, and the move buttons inside an order, only cover the worker's workshop; the server refuses moves and problem reports on another workshop's items (`other_workshop`). Other items stay visible, read-only, labelled with their workshop.
- The ready gate is unchanged and order-wide: anyone can mark the order ready once every item, in every workshop, is at quality check. A worker whose part is done sees who the order is waiting for.
- Mixed orders print one workshop slip per workshop. New garment type **Carpet** (fixed price per piece) and a worker **Fethi** (PIN 4444) in the seed.

## 4c. Added after delivery: new layout, dashboard and stock summary

- **Layout.** Left sidebar (right in Arabic) with grouped links: Main (Dashboard, Stock summary), Daily work, Finance, Catalogue & team (open Settings tabs directly via `?tab=`), System. On phones it is a slide-out menu. Backup of the previous state: git tag `backup-2026-11-15-before-redesign` and `backups/` (database dump + git bundle, not in git).
- **Dashboard.** Stat tiles follow the data-viz stat-tile rules: value in text colour, signed change vs the previous period of the same length, sparkline of the daily values, status as icon + words. One hero figure (money collected). Cards link to the page behind them (workshop, collect, stock).
- **Stock summary** (`/stock`, owner and manager). Customers' garments counted in pieces per garment type: received and handed over in the period, and what is in the shop now (waiting, in process, on hold, ready), filterable by period and workshop. Read live from the order items (`src/lib/stock.ts`); the dashboard's "Stock in the shop" table uses the same function, and an e2e test checks both agree.

### Blue theme and picture-style dashboard

- Theme switched from teal to blue with a navy sidebar (tokens in `globals.css`; every text pair checked at 4.5:1 or better in both themes). Charts use the data-viz reference blue/orange pair, validated for colour-blind separation and contrast on the light and dark card surfaces. Backup of the teal version: tag `backup-2026-11-15-before-blue`.
- Dashboard: welcome header, four headline cards with round coloured icons, compact cards with sparklines, "Revenue overview" curve (collected, filled; billed, dashed), donut of garments in the shop by state, recent orders, popular services, and circle stats (payment methods, workshop load, collection rate ring, period summary). Donut legends list every value and share, so nothing depends on colour or hover.

### Customers, orders list, business clients and invoices, supplies

- **Customers** (`/customers`, reception and up): search, business filter, per-customer page with totals, order history, edit; "New order" opens reception with the customer chosen. Business terms (flag, discount %, matricule fiscal, address) are editable by owner/manager only (`price.override`) and audited.
- **All orders** (`/orders`): search by name, phone or number; status, date range and "unpaid only" filters (column comparison `paid < total`); totals for the whole filter.
- **Business clients and monthly invoices** (`/invoices`, owner/manager): the client's discount is applied automatically at reception (no manager PIN) on top of any approved manual discount; payment is skipped and pickup is "on account". Owner creates one invoice per client and month from the uninvoiced orders of that month; numbering uses a per-shop counter (`OrderCounter.nextInvoiceNumber`, row-locked, gap-free). Prices include TVA 19%: the invoice shows HT/TVA/TTC, deposits already paid, timbre fiscal 1.000 and net to pay, with both matricules fiscaux; A4 print page. "Mark paid" (transfer, cheque, cash, card) settles each order with a Payment; an unpaid invoice can be cancelled (number kept, orders released). New payment methods TRANSFER and CHEQUE; the dashboard groups them into one "Transfer / cheque" slice (only 3 palette colours stay distinguishable on every pair).
- **Supplies** (`/supplies`, owner/manager): items with unit and minimum; a purchase adds stock and creates the matching expense in one transaction; use cannot go below zero (conditional update); counts record the difference. Low items are flagged on the page and on the dashboard.
- Tests: unit tests for the invoice maths; e2e for the business flow (discount, invoice, transfer payment), supplies (purchase creates the expense, over-use refused) and the orders list.
- Known limits: the timbre fiscal is shown on the invoice but not recorded as a payment line; invoices cover orders by the month they were received in; seeded demo orders of the hotel are not discounted (the seed bypasses the order rules).

## 4d. Added after delivery: deliveries

- **Two kinds of trip** (`/deliveries`): a PICKUP fetches dirty clothes (the order is created at the shop afterwards, from the finished pickup: "Create the order" opens reception with the customer and the pickup), a RETURN brings a ready order back.
- **Driver role** (new `DRIVER` in the staff list, PIN login): sees only `/deliveries` (other pages send them back there). Cards show phone (tap to call), address (opens a map), note, order number, rack, whether the order is ready, and the amount to take at the door. Staff with `delivery.manage` (owner, manager, reception) request and cancel trips; `delivery.run` (those plus the driver) marks them done.
- **Price**: one fixed fee per trip, set in Settings > Shop (0 = free; the page warns the owner while it is 0). The fee is stored on the trip and added to the order total (reception switch "Bring the clothes back", the order page button, or the pickup that the order comes from). Cancelling a pending trip takes the fee back off, unless the customer already paid more than the new total.
- **Handing over**: marking a RETURN done also collects the order (shared `collectInTx`, same rules as the counter: only when the order is ready, conditional update against double collection). The driver chooses cash or card for the balance; business clients stay on account. The driver's cash is recorded as a payment without a cash session, so it is not counted in the shop till.
- Data: additive migration (`Delivery`, enums, `Role.DRIVER`, `Tenant.deliveryFee`). Seed adds the driver Karim (PIN 5555), one pickup and one return for today.
- Tests: two e2e flows (request, driver fetches, order from pickup; driver delivers a ready order and takes the balance).
- Known limits: all drivers see all trips (no assignment per driver); no route planning; the delivery fee is not split into its own line on invoices (it is part of each order total); no customer notification when a trip is done.

## 4e. Added after delivery: garment photos, daily capacity, installable app

- **Intake photos**: up to 3 per garment at reception (camera on a tablet or phone, file picker on a PC), up to 4 per garment on the order page, where staff can also add or remove them until the order is handed over. The browser shrinks each photo to a JPEG of at most 1280 px (about 100-200 KB) before upload. Photos are saved in the database (`GarmentPhoto`, bytea), so the nightly backup and the restore button cover them; they are served only to signed-in staff through `/api/photos/[id]`. The server checks the JPEG signature, the size (600 KB) and the per-garment limit. Photos upload after the order is saved (`createOrder` returns the first item id of each line); a failed upload never loses the order and a toast says how many failed.
- **Daily capacity** (Settings > Shop, 0 = off): reception sees a warning under the due date when the garments already due that day (shop clock, not yet handed over) plus the new order go above the limit. It is a warning only; the order can still be saved. API: `/api/capacity?date=YYYY-MM-DD`.
- **Installable app**: `manifest.webmanifest` (start page `/`, so the driver lands on Deliveries), blue icons, apple-touch icon, blue theme colour. The Deliveries page shows an Install button when the browser offers one, otherwise a one-line "Add to Home screen" tip.
- Data: additive migration (`GarmentPhoto`, `Tenant.dailyCapacity`). Seed: capacity 30.
- Tests: e2e for photo add, load and remove; capacity warning; manifest and install tip.
- Known limits: workers do not see the photos on the workshop screen (only the order page); photos are not cleaned up when old orders are deleted (orders are never deleted today); the browser only offers the real "Install" button over https, and a phone away from the shop's wifi cannot reach a server that runs only on the shop computer.

## 4f. Added after delivery: security basics and reminders

- **PIN login only for reception, workers and the driver** (`PIN_LOGIN_ROLES` in `src/auth.ts`, enforced in the sign-in itself, and the login screen no longer lists the owner or managers). Owner and managers use email and password. Their PIN is still used as the manager approval PIN for discounts.
- **Extra backup copy**: set `BACKUP_COPY_DIR` (USB drive or a cloud-synced folder) and every backup, nightly or manual, is copied there too, and old automatic copies are pruned like the main ones. A failed copy never loses the backup; the nightly log says `(COPY FAILED)` and the Backups tab warns. Settings > Backups shows whether an extra folder is set.
- **Security headers** (`next.config.ts`): `nosniff`, no framing, same-origin referrer, camera only for this site. No CSP yet.
- **Reminders page** (`/reminders`, reception and up): ready orders still in the shop (a friendly "ready" message, a reminder once they have waited 3 days) and orders handed over with money still owed (new editable "payment reminder" template in Settings > Messages). Each row shows the days, the balance, the last message sent (from the existing notification log) and a WhatsApp link that logs itself when clicked. Business clients are left out of the unpaid list: they are billed on the monthly invoice.
- Tests: reminders page and the PIN screen no longer offering the owner.
- Still open: demo passwords and PINs must be changed in Settings > Staff before real use; no https; the login lockout is kept in memory and resets when the server restarts; backups are not encrypted; the database password on the shop computer is the default.

## 5. Not built (out of scope, or not specified enough)

- Issue **photo upload** (`Issue.photoUrl` exists). It would need file storage, which is a paid service, so I didn't add one without asking.
- **Cancelling a paid order** (owner-only in §4): no screen in §7 describes it.
- Everything in §10: customer site, delivery/driver, WhatsApp API, QR codes, offline mode, multi-branch UI, SaaS onboarding. A new tenant currently needs a seed-like script (tenant, branch, counter, owner).

## 6. Known limits and risks

- **PIN brute force.** Sign-in locks a user or email for 5 minutes after 5 wrong PINs, but the counter lives in server memory: it resets on restart and is not shared across Vercel instances. The **manager PIN** typed at reception is not rate-limited. Move both counters to the database before going live.
- **Cash taken while the register is closed** is recorded, but it is not counted in any session. The Cash page warns about this, but nothing blocks it.
- **Time zone** is fixed at UTC+1 (Tunisia has no DST). It needs to become a tenant setting before selling abroad.
- **80 mm printing** was only checked as on-screen layout (`@page 80mm`). Do one real print on the shop's receipt printer to set margins.
- **Milestone commits** were made after the build, grouped by milestone, so an individual intermediate commit may not build on its own. The branch head builds and passes all checks.
- The e2e tests add orders and customers to the dev database each run. Run `npm run db:seed` to reset.
