# Stacker

A personal finance PWA: tracks money in and out, forecasts daily cash flow, and answers one question on the front page — **what can I safely spend right now?**

Runs entirely on Cloudflare's free tier. See [PLAN.md](./PLAN.md) for the full product plan and build order; this file is how to run it.

**Status:** Phases 0–1 complete. The forecast works end to end: add accounts, import your bank's CSV, add recurring bills, and the dashboard tells you what you can safely spend. Bank sync, invoice OCR and investments are Phases 2–4.

## Stack

Next.js 15 (App Router) on Cloudflare Workers via [OpenNext](https://opennext.js.org/cloudflare) · D1 (SQLite) + Drizzle · R2 for invoice files · Better Auth (magic link) · Resend · next-intl (EN/SK) · Tailwind v4 + shadcn/ui · Vitest.

## Quick start

```bash
npm install
cp .dev.vars.example .dev.vars      # runtime vars for the Worker
cp .env.example .env.local          # build-time / CLI vars

# a real secret, not the placeholder
sed -i '' "s|dev-only-secret-replace-me-with-openssl-rand-hex-32|$(openssl rand -hex 32)|" .dev.vars

npm run db:migrate:local            # create tables in the local D1
npm run dev                         # http://localhost:3000
```

With `MAGIC_LINK_TRANSPORT="console"` (the default in `.dev.vars.example`) sign-in links are printed to the terminal rather than emailed, so you can log in without a Resend account. Paste the URL into your browser.

## Environment variables

Two files, and the difference is load-bearing:

| File | Read by | Use for |
|---|---|---|
| `.env.local` | Next.js build, drizzle-kit, wrangler CLI | build-time config, CLI credentials |
| `.dev.vars` | the **Worker runtime** under `next dev` / `wrangler dev` | anything server-side code reads via `process.env` |

A runtime secret placed only in `.env.local` will be `undefined` inside a route handler. Both are gitignored; `.env.example` and `.dev.vars.example` document them.

**Read config through `lib/env.ts`, never `process.env` directly.** The two local commands disagree about where `.dev.vars` ends up: `wrangler dev` shims it into `process.env`, while `next dev` surfaces it only via `getCloudflareContext().env`. Code that reads `process.env` therefore works when previewing the built Worker and silently sees `undefined` under `next dev` — the command you run all day. `envVar()` / `requireEnvVar()` check both.

In production, every secret goes in with `wrangler secret put NAME` — never in `wrangler.jsonc`, which is committed.

## Provisioning Cloudflare

One-time, needs your account. `wrangler.jsonc` ships with a placeholder `database_id`.

```bash
npx wrangler login

npx wrangler d1 create stacker-db          # copy the id into wrangler.jsonc
npx wrangler r2 bucket create stacker-invoices

npm run db:migrate:remote

npx wrangler secret put BETTER_AUTH_SECRET # openssl rand -hex 32
npx wrangler secret put BETTER_AUTH_URL    # https://your-app.workers.dev
npx wrangler secret put RESEND_API_KEY
npx wrangler secret put MAGIC_LINK_FROM    # Stacker <noreply@yourdomain>

npm run deploy
```

`BETTER_AUTH_URL` must match the origin you actually browse, since magic links are built from it.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Next dev server, with D1/R2 bound through Miniflare |
| `npm run build` | Production Next build |
| `npm run preview` | Build the Worker bundle and serve it locally — closest thing to production |
| `npm run deploy` | Build and deploy to Cloudflare |
| `npm test` | Vitest unit tests |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run db:generate` | Generate a migration from `lib/db/schema.ts` |
| `npm run db:migrate:local` / `:remote` | Apply migrations |
| `npm run cf:types` | Regenerate `cloudflare-env.d.ts` — run after editing `wrangler.jsonc` |

`cloudflare-env.d.ts` is generated (500 KB of Workers runtime typings) and gitignored; `predev`, `prebuild` and `pretypecheck` regenerate it automatically.

## Project conventions

**Money is integer cents, always.** Every column is suffixed `_cents`; every amount enters through `parseMoneyToCents()` and leaves through `formatMoney()`. Floats are never used for money — `tests/unit/money.test.ts` has the case that shows why (`1.005` rounds the wrong way through a float, correctly through the string parser).

**Dates in the forecast are calendar dates, not instants.** `lib/dates.ts` works in `YYYY-MM-DD` strings and only converts to a timestamp at the storage boundary. "Rent leaves on the 15th" is a claim about the user's local calendar; walking UTC instants drifts across DST and lands day-31 bills in the wrong month.

**Every query is user-scoped.** Route handlers get the user id from `requireSession()` / `requireUserId()` and filter on it. Phase 1 adds `lib/db/scoped.ts` to make that structural rather than a habit.

**The auth instance is per request.** `getAuth()` and `getDb()` close over the D1 binding, which only exists inside a Cloudflare request context — never hoist either to module scope.

**D1 allows 100 bound parameters per query.** A multi-row insert binds `rows × columns`, so a 15-row insert into an 8-column table already fails — a limit you hit at seed size, not at scale. Batch inserts go through `chunkForInsert()` in `lib/db/chunk.ts`, which chunks by parameter budget so adding a column can't silently push a query over.

**The forecast engine is pure.** `lib/forecast/` takes plain arguments and returns plain data — no database, clock or locale. That is what makes it testable, and the tests are non-negotiable (PLAN.md §12.5).

## Design

The visual language is "Ledger": warm paper and ink, with colour reserved almost entirely for money. Income wears the accent, ordinary spending stays ink, and red appears only when something is actually wrong — a wall of red on your own spending is stressful and stops meaning anything.

Every colour was validated rather than eyeballed: the accent clears the lightness band, chroma floor and 3:1 surface contrast in both modes, and all text pairs clear WCAG AA. Dark mode is a selected set of steps for the dark surface, not an inverted light palette; the two token blocks in `app/globals.css` are duplicated deliberately (a media query can't join a selector list) and must be kept in sync.

Type is one family — Manrope, including the hero figure, since a display or serif face on a money number reads as decoration. The `latin-ext` subset is required for Slovak diacritics. Motion is one easing and three durations, with a real `prefers-reduced-motion` path.

## Testing

```bash
npm test              # unit
npm run test:watch
```

Unit tests cover money formatting/parsing, calendar-date arithmetic (including DST boundaries and month-end clamping), and ULID generation. The forecast engine's tests arrive with the engine in Phase 1 and are non-negotiable — see PLAN.md §12.5.

## Repo layout

See PLAN.md §9. Short version: `app/` routes (`(auth)` and `(app)` groups), `components/` UI, `lib/` everything else — `db/`, `auth/`, `i18n/`, `money.ts`, `dates.ts`.

## Known issues

`npm audit` reports 7 advisories, all transitive inside Next's own toolchain (`postcss`, `sharp`) and drizzle-kit's bundled esbuild. None are reachable at runtime on Workers, and none can be fixed without downgrading Next. Tracked as PLAN.md §17.7.
