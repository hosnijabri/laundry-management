# Blanchisserie — staff app & owner dashboard (Phase 1)

![Laundry management app](docs/cover.jpg)

Portfolio with screenshots of all my projects: https://portfolio.hosnijabri9.workers.dev/

Reception, workshop and owner analytics for a laundry / dry-cleaning shop in Tunisia.
Arabic (RTL, default), French and English; light and dark themes; phone, tablet and desktop.

The spec is [docs/blanchisserie-phase1.md](docs/blanchisserie-phase1.md). The delivery report (what was built, decisions, limits) is [docs/PHASE1-REPORT.md](docs/PHASE1-REPORT.md).

## Stack

Next.js 16 (App Router, TypeScript strict) · Tailwind CSS 4 + shadcn/ui (Radix, RTL) · Prisma 7 + PostgreSQL · Auth.js v5 (email/password + 4-digit PIN) · next-intl · TanStack Query · React Hook Form + Zod · Recharts · Vitest · Playwright.

## Run it locally

Requirements: Node 20+ (tested on Node 26), PostgreSQL 14+.

```bash
npm install                      # also runs `prisma generate`
cp .env.example .env             # then set DATABASE_URL and AUTH_SECRET
npx prisma migrate deploy        # create the tables
npm run db:seed                  # demo shop, staff and ~26 orders
npm run dev                      # http://localhost:3000
```

`AUTH_SECRET`: any random 32+ byte string, for example `npx auth secret` or
`node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`.

npm 11 blocks dependency install scripts by default. If `prisma` complains about missing engines, run
`npm install-scripts approve @prisma/engines prisma esbuild` and `npm rebuild`.

### Demo logins (from the seed)

| Who | How | Lands on |
| --- | --- | --- |
| Yasmine (owner) | email `owner@example.com`, password `Demo-Owner-2026!` (PIN `9999`) | Dashboard |
| Sami (reception) | Staff tab → Sami → PIN `1111` | New order |
| Mouna (main laundry) | Staff tab → Mouna → PIN `2222` | Workshop |
| Hichem (main laundry) | Staff tab → Hichem → PIN `3333` | Workshop |
| Fethi (duvets, curtains & carpets workshop) | Staff tab → Fethi → PIN `4444` | Workshop |

**Two workshops.** Clothes go to the main laundry; duvets, curtains and carpets go to a second workshop. Each garment type picks its workshop in Settings → Garments & prices, and each worker can be tied to one workshop (Settings → Staff); they then see and move only that workshop's items. An order is ready once every workshop has finished. Order 1024 in the seed mixes both.

The owner PIN also works as the **manager PIN** that reception needs for discounts and price changes.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server on port 3000 |
| `npm run build` / `npm start` | Production build / server |
| `npm run lint` | ESLint |
| `npm run typecheck` | Route types + `tsc --noEmit` |
| `npm test` | Vitest: business rules, permissions, i18n completeness, concurrent order numbering (needs the test DB) |
| `npm run test:e2e` | Playwright flows on their own server (:3100) and database (`blanchisserie_test`, migrated and reseeded each run). Never touches your real data |
| `npm run db:migrate` | Create a new migration in development |
| `npm run db:deploy` | Apply migrations (production / CI) |
| `npm run db:seed` | Reset and reseed the demo tenant `yasmine` (deletes its orders, customers, payments) |
| `npm run db:backup` | Back up the whole database to `backups/` and delete automatic backups older than 30 days |

### Test database

`npm test` uses `TEST_DATABASE_URL`, defaulting to `postgresql://postgres:postgres@localhost:5432/blanchisserie_test`. Create it once:

```bash
createdb blanchisserie_test
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/blanchisserie_test" npx prisma migrate deploy
```

Playwright needs Chromium once: `npx playwright install chromium`. The e2e server keeps its build in `.next-test/` and its backups in `.backups-test/`, so it runs beside `npm run dev`.

## Backups and restore

- **Nightly:** Windows Task Scheduler runs `scripts\backup.cmd` every day at 23:30 (task "Blanchisserie nightly backup"; it runs while the shop computer's user is logged in). Output is appended to `backups/backup.log`. Automatic backups are kept 30 days.
- **From the app:** Settings → Backups (owner only) lists every backup, has **Back up now**, and **Restore** on each row. A restore replaces the whole database in one transaction (if it fails, nothing changes), takes a "before restore" backup first so it can be undone, and then applies any migrations newer than the backup.
- **Setup:** `pg_dump` and `pg_restore` must be installed with PostgreSQL. Set `PG_BIN_DIR` in `.env` to their folder (for example `C:\Program Files\PostgreSQL\18\bin`) unless they are on `PATH`. `BACKUP_DIR` changes the folder (default `./backups`). Set `BACKUP_COPY_DIR` to a USB drive or cloud-synced folder to get a second copy of every backup.
- **New computer:** register the nightly task again (adjust the path):

  ```powershell
  schtasks /Create /TN "Blanchisserie nightly backup" /SC DAILY /ST 23:30 /TR '"C:\path\to\presing\scripts\backup.cmd"' /F
  ```

- **Copy backups elsewhere.** Files in `backups/` are lost with the disk. Copy them regularly to a USB key or cloud folder.
- A backup holds the **whole** database, every shop in it. That is right for one self-hosted shop; with several shops on one database, restore must become a platform-admin action.

## Deploying (Vercel + Neon/Supabase)

1. Create a Postgres database and copy its connection string (pooled is fine; Prisma uses `@prisma/adapter-pg`).
2. In Vercel set `DATABASE_URL`, `AUTH_SECRET`, `AUTH_TRUST_HOST=true` and optionally `DEFAULT_TENANT_SLUG`.
3. Run `npx prisma migrate deploy` against that database (locally or in a build step), then `npm run db:seed` only if you want demo data.

## Project layout

```
prisma/              schema, migrations, seed
src/lib/rules.ts     pure business rules (spec §6) — unit-tested
src/lib/permissions  role matrix (spec §4)
src/lib/db.ts        Prisma client + tenant-scoping extension
src/lib/session.ts   current user, page guard, runAction() wrapper for every server action
src/actions/         server actions: orders, workshop, cash/expenses, settings, auth
src/app/api/         route handlers polled by TanStack Query (workshop, dashboard, search, customers)
src/app/(app)/       screens behind login: reception, collect, orders, workshop, cash, dashboard, expenses, settings
src/app/print/       80 mm ticket route
messages/            ar / fr / en
tests/               Vitest
e2e/                 Playwright
```

## How the important parts work

- **Tenant isolation**: `tenantDb(tenantId)` injects `tenantId` into every top-level `where`/`data`. Raw SQL (only the order counter) filters by tenant by hand.
- **Server-side checks**: every server action runs through `runAction(schema, permission, input, fn)` → session → role → Zod → handler. Pages use `requirePage(permission)`; APIs use `requireApi(permission)`.
- **Order numbers**: `UPDATE "OrderCounter" … RETURNING` inside the order's transaction (gap-free, tested with 20 concurrent creations).
- **Money**: stored as `Decimal(10,3)`, computed in integer millimes, shown with 3 decimals.
- **Stage moves**: validated against the item's service route on the server, with a conditional update so two devices cannot double-move a garment. Undo within 10 s (same user); owner can revert from history.
- **Live lists**: workshop board refreshes every 15 s, dashboard every 20 s (no WebSockets).
