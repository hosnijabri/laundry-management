# Design pass: "the wash cycle"

A visual and motion pass on the staff app. Server actions, data, routes and permissions are unchanged.

## Concept

The app should feel like a laundry, not a generic admin template. Three motifs carry it:

- **Water and bubbles.** Soft aqua light behind every screen, rising soap bubbles in the sidebar, the login and the dashboard hero, and wave lines on water surfaces.
- **The porthole.** A washing-machine door (chrome ring, glass, sloshing water, tumbling clothes) is the brand object. It's on the login card and in the dashboard hero.
- **The cycle.** Garment stages read as a journey. The workshop tabs sit on a dashed conveyor line. Each order shows a five-step rail (waiting → washing → ironing → ready → collected) with a water line filling up to the slowest garment.

## Tokens (src/app/globals.css)

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `--foam` | `#22b8cf` | `#3fd0e0` | Decorative accent only (bubbles, waves, pill edge). Never text. |
| `--foam-soft` | `#dff6fa` | `#0f2f38` | Tinted surfaces (porthole glass, finished steps) |
| `--foam-ink` | `#0b6b7d` | `#7fe0ec` | Text and icons on foam surfaces (AA) |
| `--water-1` / `--water-2` | blue / aqua | darker pair | Water gradient inside the porthole |
| `--hero-from` / `--hero-to` | `#1d5fe0` → `#0f3a9e` | `#2a55c7` → `#0f2457` | Dashboard hero band, always white text |
| `--ease-out` | `cubic-bezier(.22,1,.36,1)` | | The one easing for all motion |
| `--ease-spring` | `cubic-bezier(.34,1.56,.64,1)` | | Physical things only: squish, pop, drop, pill slide |

Tailwind gets `bg-foam`, `text-foam-ink`, `fill-foam-soft` and so on. The existing palette is unchanged.

## Motion rules

- Durations are 150–350 ms for UI feedback and up to 900 ms for one-off fills (water level, donut spin-in). Loops are slow (3–9 s) and decorative.
- Only `transform` and `opacity` animate. Nothing animates layout, so it stays smooth on counter tablets.
- There's no animation library. CSS keyframes do the work, plus React 19.3's built-in `<ViewTransition>` for page changes and the sliding pills. The only script is `CountUp` (requestAnimationFrame).

## Shared pieces

| Piece | File | Used in |
| --- | --- | --- |
| `.rise` + `.stagger` | globals.css | `Section`, `Stat`, `EmptyState`, login card, staff buttons, workshop rows, dashboard grids |
| `.lift` (hover raise) | globals.css | Clickable `Stat` cards, workshop rows, staff buttons, garment tiles |
| `.gleam` (water-light skeleton) | globals.css → `ui/skeleton.tsx` | Every `Skeleton`, staggered in `(app)/loading.tsx` |
| `.pop`, `.drop-in`, `.spin-in` | globals.css | PIN dots, toast icons, new-order banner, ticket lines, donuts and rings |
| Button squish | `ui/button.tsx`, `chip.tsx` | All buttons and chips (`active:scale`) |
| `Bubbles` | `components/motion/bubbles.tsx` | Sidebar brand and foot, login background, dashboard hero |
| `Porthole` | `components/motion/porthole.tsx` | Login (fills with each PIN digit, spins and zooms through on sign-in), dashboard hero (spins while refreshing) |
| `Liquid` | `components/motion/liquid.tsx` | Water level behind the Active and Ready cards (share of garments in the shop), dashboard hero |
| `CountUp` + `countFrame` | `components/motion/count-up.tsx`, `lib/count.ts` | Every `Stat` value, donut and ring centres (tested in `tests/count.test.ts`) |
| `StageIcon` | `components/motion/stage-icon.tsx` | Workshop rail, order rail (includes a custom iron icon) |
| `StageRail` | `components/motion/stage-rail.tsx` | Order page |
| Page transition | `(app)/template.tsx` + `::view-transition-*(.page-in/.page-out)` | Every screen change inside the app |
| Sliding pills | `<ViewTransition name="nav-pill" / "stage-pill">` | Sidebar active link, workshop active stage |
| Sleeping machine | `EmptyState` in `components/bits.tsx` | Every empty list |

Other touches: a gradient bar before every page title (`PageHeader`), a wave at the foot of the sidebar, icons that wiggle on hover in the sidebar and on the garment tiles, and a basket that hops each time a garment is added at reception.

## Turning motion off

- **Per user:** the OS "reduce motion" setting. Under `prefers-reduced-motion: reduce` every animation and transition runs in ~0 ms, the decorative loops (bubbles, gleam) are hidden, view transitions are instant, and `CountUp` shows the final number straight away.
- **For everyone:** delete the `@keyframes`/motion block in globals.css and `src/app/(app)/template.tsx`. Components keep working because none of them depend on motion to show data.

## Known limits

- View transitions need Chromium 125+ or a recent Safari or Firefox. Other browsers swap pages instantly, which is fine.
- The pill slide and page transition only play on in-app navigation. They don't play on browser back or forward, by design of the View Transitions API.
- Headless screenshots don't paint view-transition snapshots. To check them, read the computed style of `::view-transition-group(nav-pill)` (done during this pass) or watch in a real browser.
- The water level on the Active and Ready cards is the share of *garments in the shop*. It's decorative: the number on the card is the value.
- `npm run lint` also scans the untracked `.agents/` skill folder and reports thousands of issues there. `npx eslint src tests e2e` is clean. Adding `.agents/**` to the ESLint ignores would fix it, but that's outside this pass.
- Print views (tickets, invoices) are untouched on purpose.
