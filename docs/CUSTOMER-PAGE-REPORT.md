# Customer page: delivery report

Branch `phase-1`, 2026-12-07. Not committed yet.

## What the customer gets

A page built for the phone at `/c/<secret>`, one per customer. There is no account and no password. The shop sends the link by WhatsApp. It opens in the customer's language (AR/FR/EN), and they can switch the language and between light and dark themes.

The page has three tabs, in a bottom bar like a phone app:

1. **Orders**
   - A greeting with what is in progress or ready, and a "Book a pickup" button.
   - Each current order with:
     - its status
     - the wash-cycle progress rail
     - the due date
     - what is left to pay
     - under "Details", every garment and its stage
   - Ready orders come first and show a green badge on the tab.
   - Coming trips are shown, and an online request can be cancelled from there.
   - Past orders are listed and link to their tracking page.
2. **Pickup**
   1. Choose a service (wash and iron, dry cleaning, iron only…).
   2. Tap + / − on garment cards, which show their icon and price.
   3. A bar at the bottom keeps the number of pieces and an estimated price.
   4. Then enter the address (filled in from the customer record), pick a day among the next 7, a time of day and a note for the driver.
   5. The summary shows the clothes, the trip fee and the estimated total. It says clearly that the shop confirms the price.
3. **Account**
   - loyalty points (orange card)
   - prepaid packs with what is left
   - the shop's hours, address (opens Maps), Call and WhatsApp

## What the staff get

- **Customer page › "Customer page"** has three buttons:
  - **Create the link**
  - **Send by WhatsApp**: the message is in the customer's language.
  - **Copy link**
  - **New link** replaces the link if it leaked; the old one stops working, and the reset is logged in the audit log.
- **Deliveries**: online requests show **"Booked online"**, the time of day and the clothes, for example "2× Shirt (Wash + iron)".
- **Top bar**: a truck badge counts online pickups that are not done yet.
- **Reception**: "Create the order" after an online pickup opens the order form already filled with one line per garment the customer chose. Staff check, add colours and save as usual. The pickup fee is carried over as before.

## How it is built

- **Database** (migration `20261207090000_customer_portal`):
  - `Customer.portalToken`: a unique UUID, created only when staff first share the link.
  - `Delivery.items` (JSON) and `Delivery.slot`.
  - `Delivery.createdById` can now be empty, which means "booked by the customer". Deleting a user is still blocked when they created deliveries.
- **Customer actions** (`src/actions/portal.ts`): the secret link is the only key.
  - The server re-checks everything: garments and services must be active and belong to this shop, the date must be within today to 30 days ahead, and the address must be 5–200 characters.
  - Only one open online request is allowed per customer, so a leaked link cannot flood the driver's list.
- **Prices** use the same rule as reception (`itemPriceMillimes`), so the estimate matches the counter for the same garments.
- **Interface**: `src/app/c/[token]/page.tsx` loads the data; `portal-app.tsx` is the phone interface. It reuses the app's porthole, bubbles, progress rail and garment icons, so it looks like the rest of the product.

## Tests

- 2 new unit tests (`tests/portal.test.ts`); 48 of 48 pass.
- 1 new end-to-end test covers the full flow:
  1. staff create and send the link;
  2. the customer, on a phone-sized screen, sees the order;
  3. the customer books 2 shirts;
  4. the shop sees "Booked online" with "2× Shirt" and picks it up;
  5. reception opens with 2 lines.
  - 23 of 23 end-to-end tests pass.
- The type check and lint are clean.
- Checked by eye in Arabic, light and dark, at phone size.

## Limits and choices

- **Links only work outside the shop once `PUBLIC_URL` is set** to the real web address. Until then, links use the address the app was opened on.
- No SMS or password login. The link is the key, like the tracking page. Anyone who has the link sees that customer's orders and amounts, which is why "New link" exists.
- New customers who have never come to the shop cannot book yet, because they need a link from staff first. A public "book a pickup" page for new customers would be the next step.
- Customers cannot yet ask for their ready order to be delivered home. Staff still do that from the order.
- The price is an estimate. Packs, discounts and express are applied at reception.
- No online payment.
