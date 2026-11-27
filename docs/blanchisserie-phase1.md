# Blanchisserie Management System — Phase 1 Spec

> Put this file at `docs/blanchisserie-phase1.md` in the project. It is the single source of truth for Phase 1.
> Working prototype of the intended UX (sample data, no backend): https://claude.ai/artifact/D2NWgpnXWExeDtxQPchDm7

## 1. Context

A traditional laundry / dry-cleaning shop (blanchisserie) in Tunisia. Customers drop clothes at a reception counter, staff register them, the workshop (atelier) washes, dries, irons and checks them, and customers collect them later. The shop already uses paper tickets. We are digitising this **without QR codes or label printers** in v1.

Phase 1 builds the **staff app** (reception + workshop) and the **owner/admin analytics dashboard**. The customer website and app come in Phase 2.

The product must work for **one shop now** but be **multi-tenant from day one** so it can later be sold as SaaS to other laundries.

## 2. How to work

1. **Milestone 0 first:** inspect the existing repository (structure, framework versions, existing DB/auth/UI code). Report what exists, what you will reuse, what conflicts with this spec, and a step-by-step plan. **Wait for my approval before writing code.**
2. Then build one milestone at a time (section 11). After each milestone: run lint, typecheck and tests, give me a short summary of what to try, and stop for my OK.
3. Ask before deleting files, changing existing database tables, or adding a paid service.
4. Prefer simple, boring solutions. No feature outside this spec without asking.
5. Commit after each milestone with a clear message.

## 3. Tech stack

If the repo already uses something equivalent, keep it and tell me. Otherwise:

| Concern | Choice |
| --- | --- |
| Framework | Next.js (App Router, latest stable), TypeScript strict |
| UI | Tailwind CSS + shadcn/ui, lucide-react icons |
| Forms & validation | React Hook Form + Zod (shared schemas between client and server) |
| Database | PostgreSQL + Prisma (migrations committed) |
| Auth | Auth.js (NextAuth v5) Credentials: owner/manager log in with email + password; staff log in with a 4-digit PIN on a shared device |
| i18n | next-intl, locales `ar` (default, RTL), `fr`, `en` |
| Data refresh | TanStack Query with `refetchInterval` 15–20 s on workshop and dashboard lists (no WebSockets in Phase 1) |
| Charts | shadcn/ui charts (Recharts) |
| Tests | Vitest for business rules, Playwright for 3 smoke flows |
| Hosting target | Vercel + managed PostgreSQL (Neon or Supabase); must also run locally with `DATABASE_URL` |

## 4. Users, roles, permissions

Roles: `OWNER`, `MANAGER`, `RECEPTION`, `WORKER`. (`DRIVER` comes later.)

| Action | OWNER | MANAGER | RECEPTION | WORKER |
| --- | --- | --- | --- | --- |
| Create customers & orders, print, collect | ✓ | ✓ | ✓ | ✗ |
| Take payments | ✓ | ✓ | ✓ | ✗ |
| Change a price / give a discount | ✓ | ✓ | only with a manager PIN | ✗ |
| Move garments, report issues, add notes | ✓ | ✓ | ✓ | ✓ |
| See prices and money | ✓ | ✓ | ✓ | ✗ |
| Resolve issues (retry / return as is / compensate) | ✓ | ✓ | ✗ | ✗ |
| Dashboard, expenses, staff, catalogue, settings | ✓ | dashboard + expenses only | ✗ | ✗ |
| Revert history, cancel a paid order | ✓ | ✗ | ✗ | ✗ |

- Enforce permissions **on the server** (every server action / route handler), not only by hiding buttons.
- Shared devices: a quick "switch user" with PIN; auto-lock after 5 minutes idle. Every write records `userId`.

## 5. Data model (Prisma)

Every table has `tenantId` and every query is scoped by it (a Prisma helper/extension that injects `tenantId` from the session). UUID primary keys; human numbers only for display.

- **Tenant**: id, name, slug, currency (`TND`), defaultLocale, firstOrderNumber, phone, address, openingHours
- **Branch**: id, tenantId, name, phone, address (one branch for now)
- **User**: id, tenantId, name, email?, passwordHash?, pinHash?, role, active, locale
- **Customer**: id, tenantId, phone, name, locale, notes, preferences (JSON), createdAt — unique (tenantId, phone)
- **GarmentType**: id, tenantId, nameAr, nameFr, nameEn, icon, pieces (JSON list for multi-piece items, e.g. suit = jacket + trousers with price shares), sortOrder, active
- **Service**: id, tenantId, code (`WASH_IRON`, `DRY_CLEAN`, `IRON_ONLY`, `WASH_FOLD`), names, route (ordered array of `Stage`), priceMultiplier
- **Price**: id, tenantId, garmentTypeId, serviceId, amount (Decimal), validFrom, validTo? — versioned
- **OrderCounter**: tenantId (PK), nextNumber
- **Order**: id, tenantId, branchId, orderNumber (Int), paperTicketNo?, customerId, status, receivedAt, dueAt, express, inspected, total, paid, rackSlot?, readyAt?, collectedAt?, collectedById?, createdById — unique (tenantId, orderNumber)
- **OrderItem** (one row per physical garment): id, tenantId, orderId, itemSeq, code (e.g. `1001-03`), garmentTypeId, pieceName, serviceId, priceSnapshot, colour, brand?, conditions (string[]), instructions (string[]), note?, setGroup? (links suit pieces), currentStage, onHold (bool) — unique (orderId, itemSeq) and (tenantId, code)
- **StageEvent**: id, tenantId, orderItemId, fromStage, toStage, userId, device?, createdAt, undoneAt?
- **Issue**: id, tenantId, orderItemId, type (`DAMAGE`, `STAIN_REMAINS`, `MISSING`, `OTHER`), note, photoUrl?, status (`OPEN`, `RESOLVED`), resolution?, createdById, resolvedById?, createdAt, resolvedAt?
- **Note**: id, tenantId, orderId, orderItemId?, userId, body, createdAt (internal only)
- **Payment**: id, tenantId, orderId, amount, method (`CASH`, `CARD`), cashSessionId?, userId, createdAt
- **CashSession**: id, tenantId, branchId, openedById, openingAmount, expectedAmount, countedAmount?, closedById?, openedAt, closedAt?
- **ExpenseCategory** / **Expense**: id, tenantId, branchId, categoryId, amount, date, note?, createdById
- **NotificationLog**: id, tenantId, orderId, channel (`WHATSAPP_LINK`), template, sentById, createdAt
- **AuditLog**: id, tenantId, userId, action, entity, entityId, before (JSON), after (JSON), createdAt

Stages enum: `WAITING`, `WASHING`, `DRY_CLEANING`, `DRYING`, `IRONING`, `QC`, `READY`, `COLLECTED`.

Service routes:
- WASH_IRON: WAITING → WASHING → DRYING → IRONING → QC → READY
- DRY_CLEAN: WAITING → DRY_CLEANING → IRONING → QC → READY
- IRON_ONLY: WAITING → IRONING → QC → READY
- WASH_FOLD: WAITING → WASHING → DRYING → QC → READY

## 6. Business rules (must be implemented and unit-tested)

1. **Order numbers**: inside the same transaction that creates the order, `UPDATE "OrderCounter" SET "nextNumber" = "nextNumber" + 1 WHERE "tenantId" = $1 RETURNING "nextNumber" - 1`. Never `MAX()+1`. Starting number comes from `Tenant.firstOrderNumber` (so the shop can continue its paper ticket book numbering). Test that 20 concurrent creations produce 20 unique, gap-free numbers.
2. **Garment codes**: `${orderNumber}-${itemSeq padded to 2}` → `1001-01`. Quantity 5 creates 5 OrderItems. A multi-piece type (suit) creates one OrderItem per piece, linked by `setGroup`.
3. **Price snapshot**: `priceSnapshot = current Price × service multiplier × (express ? 1.5 : 1)`, stored on the item; later price changes never alter old orders. Manual price change or discount requires OWNER/MANAGER (or a manager PIN entered at reception) and writes an AuditLog.
4. **Inspection**: an order cannot be saved unless at least one condition is recorded **or** `inspected = true` ("inspected, no remarks").
5. **Due date**: `receivedAt + 48h` (24h if express), editable by staff.
6. **Stage moves**: server validates that `toStage` is the next stage in the item's service route (or the previous stage when QC fails). No skipping, no moves on items `onHold`, no moves after READY/COLLECTED. Each move writes a StageEvent.
7. **Undo**: a move can be undone by the same user within 10 seconds (marks StageEvent `undoneAt`, restores stage). OWNER can revert any move from history.
8. **Ready gate**: an order becomes READY only when every item is at QC and none is on hold. Staff must enter a rack slot (e.g. `B-12`) and confirm the garment count. Then all items → READY, `order.readyAt` set.
9. **Issues**: reporting an issue sets the item `onHold`; the order cannot become READY until an OWNER/MANAGER resolves it (retry → item goes back to the first processing stage of its route; return as is → item continues; compensate → note + optional refund).
10. **Collection**: only READY orders; must confirm garment count with the customer; remaining balance must be paid (cash/card) unless OWNER marks it as credit. Sets COLLECTED on order and items.
11. **Search** (`/api/search?q=`): `1001-3` or `1001-03` → garment; `1001` → order (also matches `paperTicketNo`); 8+ digits → customer phone.
12. **Customer phone**: Tunisian 8-digit numbers; store normalised digits; WhatsApp links use `https://wa.me/216XXXXXXXX?text=...`.
13. **Order status** is derived: `IN_PROGRESS`, `ON_HOLD`, `READY`, `COLLECTED`, plus `LATE` flag when `dueAt < now` and not READY.
14. Money uses `Decimal`, displayed with 3 decimals (TND millimes).

## 7. Screens

### 7.1 Login & shell
- Owner login (email/password). Device login: pick your name, enter 4-digit PIN.
- Shell: top bar with shop name, current user, language switch (ar/fr/en), theme toggle; navigation by role: **Reception**, **Workshop**, **Dashboard** (owner/manager), **Settings** (owner).

### 7.2 Reception — New order (tablet-first, also works on phone)
Target: a 5-garment order in under 90 seconds.
1. Customer: phone field with live search (results while typing, show "N ready orders waiting" badge). Not found → name + phone only.
2. Garments: grid of large buttons (icon + name + base price). Tap = add one garment. Each garment line has segmented controls / chips for: service, colour (swatches), conditions (stain, tear, missing button, faded, delicate), instructions (no starch, hang, fold, low heat, hand wash), optional note, remove.
3. Express toggle, payment (now / deposit / at pickup) with method (cash / card), paper ticket number (optional), inspection checkbox, total, **Save & print**.
4. After save: ticket preview with two copies and buttons **Print** and **Send on WhatsApp** (click-to-chat link with the ticket summary).

### 7.3 Reception — Find & collect
- Search by order number or phone; list of READY orders sorted by oldest.
- Order sheet: status per stage, rack slot, balance, payment method, "I counted N garments with the customer" checkbox, **Collect**, **Notify on WhatsApp**, **Show ticket**.

### 7.4 Printing
- Route `/print/ticket/[orderId]?copy=customer|workshop|both` renders an 80 mm receipt layout (`@page { size: 80mm auto; margin: 0 }`, Arabic-capable font, large order number) and calls `window.print()`.
- Customer copy: shop name/phone, order number (very large), date, due date, garment count and short list, total, paid, balance, tracking text, uncollected-orders policy line.
- Workshop copy (goes in the basket): order number (very large), due date, express flag, one line per garment: code, type, colour, service, instructions (bold), remarks; customer signature line if any remarks.

### 7.5 Workshop (phone/tablet, mobile-first, large touch targets)
- Station selector (All, Washing, Dry cleaning, Drying, Ironing, QC) remembered per device.
- Big numeric search: order or garment code.
- Stage tabs with counts (Waiting, Washing, Dry cleaning, Drying, Ironing, QC, On hold, Ready); list of orders in that stage sorted express first, then due date; late orders with a red edge.
- Order view: header (number, customer first name, garment count, due, progress "3/5 at QC"); **group buttons** "Move all N from X to Y"; garment cards (code large, type, colour swatch, service, stage pill, instructions in red, intake conditions) with **→ next stage**, **QC fail → back**, **Report issue**; internal notes; **Ready** button (rack slot + count confirmation dialog); after Ready, a **Notify on WhatsApp** button.
- **Wrong-garment protection**: unexpected-stage warning when the opened order has no item at the device's station; customer first name + count in the header; 10 s undo toast after every move; server-side route validation.

### 7.6 Owner dashboard (desktop-first, responsive)
- KPI tiles: active orders (and garments), late orders, ready on racks, uncollected 7+ days (with unpaid value), today's revenue (cash / card split).
- Garments by stage (horizontal bars), revenue last 7 / 30 days (bars), expenses & profit for the period.
- Tables: uncollected orders (days waiting, balance, WhatsApp reminder link), employee activity (orders registered, collections, stage moves, issues reported, undos, discounts), open issues, turnaround time per service.
- Expenses: add/list by category; cash sessions: open/close with counted vs expected and difference.
- Period filter (today, 7 days, 30 days, custom) in one row above the charts.

### 7.7 Settings (owner)
Shop info, opening hours, first order number, staff (create, role, reset PIN, deactivate), garment types (names in 3 languages, icon, base price per service, multi-piece), services, expense categories, WhatsApp message templates per language.

## 8. Design direction (modern, calm, practical)

- Feel: clean, modern SaaS tool for non-technical staff. Calm and trustworthy, not flashy. Reference quality: Linear, Stripe Dashboard, Shopify POS.
- Colour: one deep teal primary (water/cleanliness), neutrals with a slight teal bias, white/very light grey surfaces. Status colours used consistently everywhere: grey = received/waiting, blue/teal = in progress, green = ready, red = issue/late, amber = express. Status always shown with a label, never colour alone.
- Typography: **IBM Plex Sans Arabic** for Arabic and Latin (fallback Noto Sans Arabic, system-ui). Clear type scale; tabular numbers for money and codes.
- RTL: Arabic is default; use Tailwind logical properties (`ms-`, `me-`, `ps-`, `pe-`, `start`, `end`) everywhere so layouts mirror automatically. Order/garment codes and phone numbers always render LTR (`<bdi dir="ltr">`).
- Touch: min 44 px targets everywhere, 56 px for primary workshop/reception actions; numeric keyboards for numbers.
- Layout: reception tablet landscape split (catalogue left / ticket right in LTR, mirrored in RTL); workshop single column on phone; dashboard grid of cards on desktop.
- Light and dark mode, both designed (not inverted). Subtle borders, 12 px radius, soft shadows only on dialogs and the floating toast.
- Empty states and loading skeletons for every list. Friendly, short microcopy in all three languages. No lorem ipsum, no emoji in the UI.
- Accessibility: visible focus rings, labels on every input, sufficient contrast in both themes, respects reduced motion.

## 9. Seed data

`prisma/seed.ts` creates: 1 tenant ("Yasmine Laundry", firstOrderNumber 1001), 1 branch, 4 users (owner email/password; reception, two workers with PINs), 10 garment types with prices, 4 services, ~25 orders across all stages over the last 14 days (some late, some ready 7+ days, one item on hold), payments, and a few expenses. Print the login credentials at the end of the seed.

## 10. Out of scope for Phase 1

Customer website & app, online ordering, pickup/delivery & driver app, automatic WhatsApp/SMS API, QR codes/scanners/reusable tags, offline order creation, loyalty/subscriptions, multi-branch UI, SaaS billing/onboarding screens, AI analytics. (The data model already allows them; do not build them.)

## 11. Milestones

| # | Milestone | Done when |
| --- | --- | --- |
| M0 | Inspect repo, propose plan | I approve the plan |
| M1 | Foundation: Prisma schema + migrations, tenant scoping, auth (email + PIN), roles guard, i18n (ar/fr/en + RTL), design tokens, app shell, seed | I can log in as each role and switch language/theme |
| M2 | Reception new order + numbering + printing | I can create an order and print both tickets on an 80 mm printer |
| M3 | Workshop dashboard + stage moves + issues + notes + undo + ready gate | I can move an order from Waiting to Ready on a phone |
| M4 | Find & collect + payments + cash session | I can collect an order, take payment and close the cash |
| M5 | Owner dashboard + expenses + employee activity | All reports in 7.6 show seed data correctly |
| M6 | Settings, polish, Playwright smoke tests, README | New order → workshop → ready → collect passes end-to-end |

## 12. Definition of done (every milestone)

- `lint`, `typecheck` and tests pass; no console errors.
- Every server action validates input with Zod and checks role + tenant.
- Works in Arabic (RTL), French and English, light and dark, on a 390 px phone and a 1280 px desktop.
- Short summary of what changed and how to test it.
