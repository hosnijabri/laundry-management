# Older customers: delivery report

Branch `phase-1`, 2026-12-07. Not committed yet. Three features for customers who don't use apps well.

## 1. One big button: "Come pick up my clothes"

- **Where:** at the top of the customer page, in the blue card: a large white button ("تعالوا خذوا ملابسي" in Arabic).
- **When it shows:** only when the shop has the customer's address and no request of theirs is already waiting.
- **What happens:**
  - One confirmation, with big "Yes, come" and "No" buttons: "Tomorrow, <date>, in the morning, at <address>. The driver calls before coming and counts the clothes with you."
  - The driver is booked for **tomorrow morning** at the saved address. There are no clothes to choose and nothing to type.
- **Shop side:** Deliveries shows the trip as "Booked online", with "No list: count the clothes with the customer at the door."
- **Choosing clothes is still possible:** a link under the button, "Or choose the clothes myself", opens the full pickup form.

## 2. Weekly pickup

- **Setting it up:** staff open the customer, then **Weekly pickup › Set up a weekly pickup**, and choose the day (shown from Monday), the time (morning, afternoon or evening) and the address. **Change** and **Stop** are there too.
- **Each week:** the trip appears on **Deliveries** by itself, marked **"Every week"**, with no list.
  - It appears when someone opens Deliveries or the customer opens their page.
  - Only one trip is made per week and date, even if many pages open at once (a unique rule in the database).
- **What the customer sees:**
  - "Weekly pickup at your door" under "Coming up".
  - On the account tab: "Every Monday, morning: we come to your door."
  - They can **skip a week** by cancelling that trip; it is not recreated.
  - They can still book an extra pickup.
- **Changes:**
  - Changing the day, time or address redoes the trip that isn't done yet.
  - Stopping takes it off the driver's list.
  - Both are written to the audit log.
- **Money:** the trip fee is the shop's normal delivery fee. When the order is created after the pickup, the fee is added to it, as with every pickup.

## 3. Family contact

- **Where:** in the customer's **Edit** form, a "Family contact" box with their name and phone. The phone is checked like any Tunisian number.
- **What it adds:**
  - **Order page:** next to "Tell the customer it's ready", a second button **"Send to Sonia"** with the same message.
  - **Reminders:** each order gets the same second button.
  - **Customer page box:** "Send to Sonia" sends them the customer page link, with a message written to them in the customer's language, so they can follow orders and book for their parent.
  - The customer header shows the family contact next to the phone.

## Built with

- **Database** (migration `20261207120000_weekly_pickup_family`):
  - New table `StandingPickup`: one per customer, weekday limited to 0–6.
  - `Delivery.standingId`, with a unique rule on (weekly pickup, date).
  - `Customer.familyName` and `Customer.familyPhone`.
- **Code:**
  - `src/lib/standing.ts`: creates the week's trips.
  - `src/actions/standing.ts`: set and stop.
  - `requestQuickPickup` in `src/actions/portal.ts`: it shares the same checks as the normal online request.
- **Tests:**
  - 2 new unit tests: next weekly date across month and year ends, and cleaning up a malformed clothes list.
  - 1 new end-to-end test covers the whole story: family contact and its WhatsApp link, weekly pickup on Deliveries, the one tap from a phone screen, both trips seen by the shop, and stop.
  - Results: 50 of 50 unit tests, 24 of 24 end-to-end tests, type check and lint clean.
  - Arabic screens checked at phone size.

## Limits

- The quick button always means **tomorrow morning**. If that doesn't suit, the driver arranges it when calling.
- Messages are not sent automatically: staff still press the WhatsApp buttons, now one per person.
- One family contact per customer.
- Searching by the family member's phone does not find the customer.
- A weekly trip only appears once someone opens Deliveries or the customer page. In practice the driver opens Deliveries every day.
