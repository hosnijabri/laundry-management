# Shop home page for customers: delivery report

Branch `phase-1`, 2026-12-07. Not committed yet.

## The problem

Opening the shop's address on a phone showed the staff PIN screen. Customers had no way in except a private link sent by WhatsApp.

## What changed

- **`/` now chooses who you are:**
  - Signed-in staff go to their home, as before.
  - A device where staff have signed in before (shop tablet, driver's phone) still opens the staff login.
  - **Everyone else gets the new customer home page, `/client`.** The staff login has a link to it.
- **The customer home page**, built for phones, in Arabic, French or English, light or dark:
  1. A blue welcome card: "Clean clothes, without leaving home", with **Ask for a pickup** and **Open my space**.
  2. Three short promises: picked up and brought back, follow every step, points on every order.
  3. **Already a customer?** Phone number plus ticket number opens their page. The ticket number is printed on the paper ticket.
  4. **Ask for a pickup:** name, phone, address, day (next 7 days), time of day, a note, and the trip fee.
     - A new phone creates the customer and opens their own page, where the pickup shows under "Coming up".
     - A known phone gets "Thank you! We will call you to confirm" only. Otherwise anyone could read a customer's orders just by typing their phone number.
  5. **Our prices**, by service, using the same price rule as reception.
  6. The shop's hours, address (opens Maps), Call and WhatsApp.
  7. A small **Staff sign-in** link.
- **The phone remembers its customer:** after opening their page, from the home page or the WhatsApp link, the shop's address opens straight on their page. "Not you? Leave this page on this phone" on the Account tab undoes it, for shared phones.

## Safety

- **Ticket numbers are short, so guessing is limited:** 8 tries per phone and 30 per connection every 15 minutes. Pickup requests are limited to 3 per phone and 10 per connection per hour.
- The limits are kept in the server's memory, like the PIN lockout, so they reset when the server restarts. They should move to the database before running several servers.
- A known phone never opens that customer's page from the home page; only phone plus a real ticket number does.
- The existing rule still applies: one open online request per customer.

## Built with

- **Pages:** `src/app/client/page.tsx` loads the shop and prices; `client-home.tsx` is the interface.
- **Actions:** `src/actions/client.ts` holds open my space, ask for a pickup, remember and forget.
- **Shared code moved out of the customer page:**
  - `src/lib/pickups.ts`: pickup creation, server-only, so no browser can call it directly.
  - `src/lib/catalogue.ts`: the price list.
  - `src/components/pickup-when.tsx`: the day and time pickers.
  - `src/components/shop-card.tsx`: the shop's details and contact buttons.
- **Tests:**
  - 1 new unit test for the rate limiter.
  - 1 new end-to-end test covers:
    1. the shop device goes to the staff login while a fresh phone gets the home page;
    2. a wrong ticket is refused and the right one opens the page;
    3. the phone remembers it, and "Not you?" undoes it;
    4. a known phone only gets the thank-you;
    5. a new person lands on their new page;
    6. the shop sees both requests.
  - Results: 51 of 51 unit tests, 25 of 25 end-to-end tests, type check and lint clean.

## Limits

- No clothes list on the home page form: the driver counts at the door. Customers can choose clothes from their own page afterwards.
- On a real web address, set `PUBLIC_URL`, and the shop should print the address (or a QR code to it) on tickets and the shop window.
- A staff member who opens a customer's link on the shop device makes that device remember the customer. Signing in as staff is not affected.

## Update: customers never see the staff screens

- **The main address always opens the customer side** for anyone not signed in, including the shop's own devices once signed out. Staff use `/login`, and the installed staff app now opens there (`start_url: /login`).
- **No staff link on the customer pages.**
- **Separate home-screen app for customers:** customer pages use their own app file (`/client.webmanifest`, which opens `/client`). A customer who adds the page to their home screen never gets the staff app.
- **`/login` hides the staff list on unknown devices.** A device where nobody has signed in shows only the email and password form, with no names and no PIN pad. After the owner (or a manager) signs in there once, the device shows the PIN list as before.
  - **New devices** (for example a new phone for the driver) need that one owner sign-in first.
  - Someone determined could fake the cookie the device check uses. They would then see staff first names, and the PIN lockout still applies.
