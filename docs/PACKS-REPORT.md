# Prepaid packs and subscriptions: delivery report

Branch `phase-1`, 2026-12-06. Not committed yet.

## What it does

The shop sells a **pack**: a fixed price for a number of garments, valid for a number of days. For example, "10 shirts for 25 DT, valid 60 days" or "monthly subscription: 30 garments for 90 DT".

1. **Settings › Packs** (owner): create plans. Each plan has:
   - a name in AR, FR and EN
   - a price
   - a number of garments
   - a validity in days (0 = never expires)
   - which garments and services it covers (none selected = all)
   - whether it is on sale

   Changing a plan never changes packs that were already sold. The terms are copied onto the customer's pack when it is sold.
2. **Selling a pack** (anyone who can take payments): from the customer page or from reception, in the pack panel of the order form. Payment is cash or card. A cash sale goes into the open register, the daily report and the dashboard, like any other payment, and it earns loyalty points.
3. **Using it at reception**: when the customer has an active pack, the order form shows it with the garments left and its end date. Every garment the pack covers costs 0; only the express surcharge is still charged. Each covered line is marked "Pack". A switch lets you skip the pack for one order.
4. **Pack rules**:
   - One garment of the order uses one garment of the pack. A suit counts once.
   - A line where the price was typed by hand is never covered.
   - With two active packs, the one that ends first is used first.
5. **Where packs show**:
   - The ticket shows a "From pack" line.
   - The order page shows a "Pack" pill on covered items.
   - The customer's tracking page shows their active pack (garments left and end date, no prices).
6. **Reminders › Packs to renew**: lists customers whose pack has 2 or fewer garments left, ends within 5 days, or ended in the last 7 days. Customers who already hold another active pack are left out. A WhatsApp button sends a renewal message in the customer's language.
7. **Cancel and refund** (owner/manager): only while the pack is unused. The refund is recorded as a negative payment in the original method. Once a garment has been used, the pack can no longer be cancelled.

## How it is built

- **Tables**:
  - `PackPlan`, for the plans.
  - `CustomerPack`, for the packs sold. Each one keeps its own copy of the plan's terms and a `used` counter.
  - `OrderItem.customerPackId`, which links each covered item to its pack.
  - `Payment`, which now belongs to an order **or** a pack.
  - Migration: `prisma/migrations/20261206215441_prepaid_packs`.
- **Database checks**:
  - A payment has exactly one owner.
  - `0 ≤ used ≤ quota`.
  - A plan's quota is above 0 and its price and validity are not negative.
- **Concurrency**: the customer's packs are locked (`FOR UPDATE`) while an order is created, so two receptions cannot use the same last garment.
- **Shared rules**: `src/lib/packs.ts` is the one place that decides coverage. Both the form preview and the server use it, so the price shown is the price charged.
- **Code**:
  - Server actions: `src/actions/packs.ts` (save plan, sell, cancel) and `src/actions/orders.ts` (use).
  - Audit log entries: `PACK_PLAN`, `PACK_SOLD`, `PACK_USED`, `PACK_CANCELLED`.
  - Translations: AR, FR and EN for every new text.

## Tests

- 5 new unit tests (`tests/packs.test.ts`); 46 of 46 pass.
- 1 new end-to-end test covers a full pack:
  1. sold on the customer page;
  2. used at reception, where the total is checked;
  3. shown on the tracking page;
  4. cancel refused once used, and a fresh pack cancelled and refunded.
  - 22 of 22 end-to-end tests pass.
- The type check and lint are clean.
- An existing test ("a reported issue blocks ready…") sometimes clicked "Resolve" before the page was ready, and that click was lost. The test now retries the click until the dialog opens. The app itself was not changed for this.

## Limits and choices

- **Your database has no plans yet.** Create them in Settings › Packs. The pack section on the customer page and at reception only appears once a plan exists. The test database seeds two example plans.
- A pack sale is a payment without an order. It is in the totals, but it is not a separate line in the daily report.
- The renewal WhatsApp text is fixed in the translations. It is not editable in Settings › Messages yet.
- No automatic renewal or card-on-file billing. The customer pays for each new pack at the counter.
- Partial refunds of a used pack are not supported, by choice. To settle one by hand, use a discount or a negative adjustment on an order.
- From the price sheet change, still open: those prices are **HT** while the app shows **TTC**. Carpets (tapis) are priced per m². Blouson sizes were guessed (court/moyen/long). Plan prices should follow the same convention.
