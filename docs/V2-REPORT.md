# V2: team bonus game, new navigation, and the 14 ideas

Branch `phase-1`, December 3, 2026. Nothing was pushed.

## Backups (taken before any change)

| What | Where |
|---|---|
| Database dump | `backups/auto-2026-12-03-19-23-56.dump` (restore from Settings › Backup, or `npm run db:restore`) |
| Whole git history | `backups/presing-2026-12-03-before-v2.bundle` (`git clone <bundle>` gives the repo back) |
| Git tag | `backup-2026-12-03-before-v2`, the last commit before this work (`git checkout backup-2026-12-03-before-v2`) |

## Navigation (more professional, more modern)

- **Sidebar:** a user card at the bottom with avatar, name, role and a quick sign-out/switch button, over the waves.
- **Header:**
  - Search box for an order number, garment code or phone. Ctrl K jumps to it.
  - Your score chip, which opens the Team page.
  - Bell with the count of ready orders waiting, which opens Reminders.
  - Date, plus a user menu with a sound on/off switch.
- **Phones:** a bottom tab bar replaces the hamburger menu: Dashboard, New order, Find & collect, Workshop, More. "More" opens the full menu in a sheet.

## Team bonus game ("who's the most active")

- **New page `/team`.** It shows:
  - the period (this week or month, or the previous one)
  - the prize banner
  - a podium for the top 3
  - race lanes for everyone
  - a "you" badge
- **Points.** Every action a worker does scores points:
  - moving a garment through a stage
  - registering an order
  - handing an order over
  - finishing a delivery
  - taking a payment
  - sending a WhatsApp message
- **Owner extras:**
  - the breakdown table per worker
  - the live activity feed
  - the "Award bonus" button for the leader, with amount and note
  - the history of past bonuses
  - The server recomputes the points itself and refuses to pay the same period twice.
- **Settings › Bonus.** Points per action, prize amount, week or month, and whether staff can see the board.
- **Records.** Bonuses are stored in a new `BonusAward` table and written to the audit log.

## The 14 ideas

| # | Idea | Where |
|---|---|---|
| 1 | Order-ready moment: bubble burst, vibration, optional ding; the "tell the customer" WhatsApp button pulses 3 times | Workbench "Ready", order page |
| 2 | Collect page as a rack: each ready order hangs on a rail with its rack slot on a tag and sways on hover | `/collect` |
| 3 | Late orders give off steam over the "Late" pill | Workshop list, workbench |
| 4 | Scan feedback: moved garments slide toward the next stage, the new stage pill pops, phones tick | Workbench |
| 5 | Capacity gauge for the chosen due day (booked + this order), orange near the limit, red past it | Reception |
| 6 | Busiest-hours heatmap (weekday × hour, last 8 weeks) | Dashboard |
| 7 | Hero porthole uses real data: water = pieces due today ÷ daily capacity, drum speed = pieces being washed | Dashboard |
| 8 | Monthly goal ring (payments this month ÷ goal); hidden until a goal is set | Settings › Shop › Monthly goal, Dashboard |
| 9 | Customer tracking page `/t/<token>`: porthole, status, progress rail, due date, hours, call/WhatsApp buttons. Language follows the customer | Public link |
| 10 | Logo and QR code on the customer ticket; the QR opens the tracking page | Printed ticket |
| 11 | A spinning drum while a page loads | All app pages |
| 12 | Optional sound (off by default), switch in the user menu | Header › user menu |
| 13 | Haptics: PIN keypad taps, stage moves, order saved, order ready | Phones/tablets that support vibration |
| 14 | Night shift: deeper dark palette, half the bubbles in dark mode | Dark theme |

## Decisions I made for you

- **The tracking page shows progress only, never prices or balances.** Anyone holding the ticket or the link can open it. The link is a random 128-bit token, and the page is marked not to be indexed.
- **Tracking links use the address the app is opened on.** Once the shop has a real domain, set `PUBLIC_URL=https://your-domain` in `.env`, so links in WhatsApp and the QR work from customers' phones outside the shop.
- **The ready WhatsApp message gets the tracking link.** Templates that have a `{link}` placeholder put it there; otherwise it is added on a new line at the end.

## Checks

- Typecheck, ESLint (src, tests, e2e) and all 38 unit tests pass. New tests cover the bonus scoring, ranking and periods, and the heatmap buckets.
- All 20 Playwright end-to-end tests pass.
  - Two had started failing after the new header search, because its hidden label clashed with the page search boxes. The fix: the header search now has its own label.
- Screenshots were checked in Arabic light on desktop and English dark on a phone: collect rack, tracking page, dashboard, ticket, workshop, reception. No console errors.
- The new migration is applied to both the dev and the test database.

## Limits

- The tracking page does not refresh by itself; the customer reloads it.
- The heatmap always covers the last 8 weeks, whichever dashboard period is picked.
- Sound and vibration depend on the device. iPhones ignore vibration.
- I could only check the screen size of the QR code. It has not been tried on the real 80 mm printer, so do one test print.
