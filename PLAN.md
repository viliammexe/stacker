# Personal Finance & Investing App — Build Plan

> A single-user (with family-share later) personal finance PWA that tracks expenses and income, forecasts cash flow, ingests invoices via OCR, sends reminders, and helps a beginner track and think about investments — hosted on Cloudflare's free tier.

**Status:** Phases 0 and 1 complete (code). Deploy step outstanding — see §16.
**Owner:** You.
**Living doc:** Update this file as decisions change during the build.

---

## 1. How to use this document

This is the source of truth for Claude Code. Sections 2–7 lock the *what* and *why*. Sections 8–15 lock the *how*. Section 16 is the phased build order — work top to bottom, don't jump ahead. Section 17 is open questions to revisit as we learn.

If Claude Code needs to deviate from this plan, it must update the plan in the same PR that changes the behaviour.

---

## 2. Vision

A **personal financial cockpit**: one place where money in, money out, upcoming bills, and investments are all visible, forecasted, and gently automated. Beginner-friendly on the investing side, respectful of the fact that the user is a software engineer on the app side.

**Core promises:**

1. I always know what I can safely spend right now.
2. I never miss a bill.
3. Adding a new bill is as easy as photographing the invoice.
4. My portfolio is visible in one place with plain-language explanations of what I'm holding.
5. Zero recurring hosting bill for personal use.

## 3. Non-goals (explicitly out of scope, MVP or forever)

- **Automated trade execution.** XTB doesn't offer a retail API and the compliance surface isn't worth it for a personal tool. We reminder + log, not execute.
- **Multi-tenant SaaS product.** Family sharing means "up to ~5 known users I trust," not a public signup flow with billing.
- **Financial advice.** The app can surface information and educational content, but never phrases anything as regulated advice. Any recommendation-shaped feature must be labeled as informational.
- **Cryptocurrency tracking** (v1 scope — can revisit later).
- **Manual double-entry accounting.** Single-entry ledger with categories is enough.
- **Tax filing.** We can export data cleanly for an accountant; we don't compute or file taxes.

## 4. Users

- **Primary (day 1):** the owner, in Slovakia, EUR-primary, some USD investment holdings.
- **Secondary (v2):** 1–4 family members / close friends. Each with their own accounts and forecast, but potentially shared bills (rent, utilities).
- **Access model:** magic-link email auth, no passwords. Family members invited by email.

## 5. MVP definition — Cash Flow Forecast

The MVP is not "all features shipped rough." The MVP is **the cash flow forecast, working end-to-end, with just enough ingestion to feed it.**

### 5.1 In scope for MVP

- Auth (magic link)
- One or more manual accounts (checking, savings, cash) with current balances
- CSV import for historical transactions (bank export as .csv)
- Manual bill entry: name, amount, due date, cadence (monthly / quarterly / yearly / one-off), category, autopay flag
- Default category set, localized EN/SK
- Basic auto-categorization: simple "description contains X → category Y" rules, plus a default rule set
- **Cash flow forecast engine** (see §12) — daily balance projection for the next 30/60/90 days
- Dashboard showing:
    - Current total balance across accounts
    - **"Safe to spend" number** — the headline
    - 30-day balance forecast chart
    - Upcoming bills list (next 30 days), sorted by due date
    - Any dates where projected balance drops below a user-set buffer, highlighted
- EN/SK toggle in settings
- PWA-installable, works offline for read-only viewing

### 5.2 Definition of done (MVP)

1. I can create an account, log in via magic link.
2. I can add 2 bank accounts manually with current balances.
3. I can import a 3-month CSV of real transactions from one of those accounts.
4. I can add 5 recurring bills.
5. The dashboard shows a "safe to spend" number that matches what I'd compute by hand.
6. The 30-day forecast chart correctly shows dips on bill due dates.
7. The whole app is installable to my home screen on iOS and Android.
8. Total Cloudflare cost so far: €0.

### 5.3 Explicitly out of MVP (v1+)

- Bank sync (GoCardless) — v1
- Invoice OCR — v1
- Push notifications & reminders — v1
- Investment module — v2
- Family sharing — v3
- Insights / trend analysis — v3

## 6. Tech stack (locked)

| Layer | Choice | Why |
|---|---|---|
| Framework | Next.js 15 (App Router) | Owner preference; RSC-friendly; excellent Cloudflare adapter via `@opennextjs/cloudflare` |
| Runtime | Cloudflare Workers | Free tier: 100k req/day, no cold starts on the free plan for the volume we're talking about |
| Hosting | Cloudflare Workers via OpenNext | Same account, same free tier |
| Database | Cloudflare D1 (SQLite) | Free tier: 5 GB storage, 25M reads/day, 50k writes/day — orders of magnitude more than we need |
| ORM | Drizzle | First-class D1 support, type-safe, migration story is clean |
| File storage | Cloudflare R2 | Free tier: 10 GB + 1M Class A ops/month; used for invoice images |
| Auth | Better Auth (magic link) | Modern, works on Workers, no vendor lock-in |
| Email | Resend | Free tier = 3k emails/month, more than enough for magic links + notifications |
| UI kit | Tailwind v4 + shadcn/ui | Fastest way to a clean, accessible UI |
| i18n | `next-intl` | Best App Router integration |
| Validation | Zod | Standard |
| Charts | Recharts | Pairs naturally with React |
| PWA | Manual manifest + service worker (or `@serwist/next`) | Avoid `next-pwa` — it's often behind Next.js versions |
| Push | Web Push API + `web-push` npm | Native, no vendor |
| OCR | Anthropic Claude API (vision-capable model) | See §7.3 |
| Bank sync | GoCardless Bank Account Data | Free tier covers all Slovak + neobanks we need |
| Market data | Alpha Vantage or Finnhub (free tier) | For investment prices; pick one during v2 |
| Broker (XTB) | CSV import of trade history | XTB has no retail API |
| Testing | Vitest + Playwright | Unit + e2e |
| Type-checking | TypeScript strict mode | Non-negotiable |
| Deployment | Wrangler CLI | Cloudflare native |

**Phase 0 pins (2026-08):** Next `15.5.23` — the newest release `@opennextjs/cloudflare@1.20` accepts below the Next 16 line. React 19.2. Tailwind **v4** (no `tailwind.config.js`; theme tokens live in `app/globals.css`). Config is `wrangler.jsonc`, not `wrangler.toml`, matching what OpenNext's tooling and `wrangler types` expect.

## 7. External integrations

### 7.1 GoCardless Bank Account Data (v1)

- **Docs:** https://developer.gocardless.com/bank-account-data/overview
- **Free tier:** yes, personal use — no cost.
- **Flow:** user clicks "Link bank" → we call GoCardless to get an institution list → user picks their bank → we redirect to bank consent → callback with `requisition_id` → we pull accounts + transactions.
- **Slovak coverage** (confirm at implementation time — provider lists can change):
    - VÚB, Slovenská sporiteľňa, Tatra banka, ČSOB, 365.bank, mBank, Poštová banka, Fio banka
- **Neobank coverage:**
    - Revolut, Wise, N26 — all supported
- **Renewal:** end-user consent expires every 90–180 days (bank-dependent, PSD2 rule). The app must gracefully prompt for re-consent.
- **Sync cadence:** cron job every 6 hours + on-demand button.

### 7.2 XTB — CSV import (v2)

- No public retail API. **Do not scrape.**
- User exports trade history from XTB platform as CSV.
- Parser handles both Slovak and English column names (XTB localizes).
- Import creates `trades` rows; positions computed from trades.
- Prices updated separately via market data API (§7.4).

### 7.3 Anthropic Claude API — invoice OCR (v1)

- **Docs (models & pricing):** https://docs.claude.com/en/docs_site_map.md — Claude Code picks the current vision-capable model at implementation time; do **not** hardcode a model without checking docs.
- **Prompt strategy:** structured JSON extraction — vendor, amount, currency, due_date, invoice_number, issue_date, VAT_number, line_items[], detected_language.
- **Cost budget:** invoices are small images/PDFs; cost per invoice will be a few cents. Cap: if a single user uploads > 100 invoices/month, throttle or surface warning.
- **Fallback:** if extraction confidence low, present raw form to user for manual edit.
- **Language:** must handle Slovak invoices (VAT terminology: DPH, IČ DPH, splatnosť, dodávateľ, odberateľ, etc.) — include Slovak examples in the extraction prompt.

### 7.4 Market data — investments (v2)

- Pick one at implementation:
    - **Alpha Vantage** (free 25 req/day — enough for daily refresh of a small portfolio)
    - **Finnhub** (free tier, more generous)
    - **Yahoo Finance** via unofficial libraries (fragile, avoid for production)
- Cache prices in D1 with TTL.

### 7.5 Web Push (v1)

- VAPID keys generated once, stored in secrets.
- Store subscription per device.
- iOS: only works on installed PWAs, iOS 16.4+ — document this in the "install on iPhone" instructions.

## 8. Data model

SQLite schema (D1) — expressed for Drizzle. Types simplified for readability; use Drizzle's inference and Zod for validation. The authoritative version is `lib/db/schema.ts`.

```sql
-- ── Identity ──
users(
  id TEXT PK,               -- ULID
  email TEXT UNIQUE NOT NULL,
  email_verified INTEGER NOT NULL DEFAULT 0,
  name TEXT,
  image TEXT,
  locale TEXT DEFAULT 'en', -- 'en' | 'sk'
  timezone TEXT DEFAULT 'Europe/Bratislava',
  currency_primary TEXT DEFAULT 'EUR',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
)

sessions(
  id TEXT PK,
  user_id TEXT FK -> users.id,
  token TEXT NOT NULL UNIQUE,
  expires_at INTEGER NOT NULL,
  ip_address TEXT,
  user_agent TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
)

-- Better Auth's provider-link table. Prefixed because PLAN.md claims
-- `accounts` for *bank* accounts.
auth_accounts(
  id TEXT PK,
  user_id TEXT FK,
  account_id TEXT NOT NULL,
  provider_id TEXT NOT NULL,
  access_token TEXT, refresh_token TEXT, id_token TEXT,
  access_token_expires_at INTEGER, refresh_token_expires_at INTEGER,
  scope TEXT, password TEXT,
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
)

-- Replaces the originally-planned `magic_links` table (see deviation note).
verifications(
  id TEXT PK,
  identifier TEXT NOT NULL,   -- SHA-256 of the emailed token
  value TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
)

-- ── Money ──
accounts(
  id TEXT PK,
  user_id TEXT FK,
  name TEXT NOT NULL,
  kind TEXT NOT NULL,       -- 'checking' | 'savings' | 'cash' | 'credit_card' | 'investment'
  currency TEXT NOT NULL,
  balance_cents INTEGER NOT NULL,      -- always integer cents to avoid float horror
  provider TEXT NOT NULL,   -- 'manual' | 'gocardless' | 'xtb'
  gocardless_account_id TEXT,          -- nullable
  last_synced_at INTEGER,
  is_archived INTEGER DEFAULT 0,
  created_at INTEGER NOT NULL
)

transactions(
  id TEXT PK,
  user_id TEXT FK,
  account_id TEXT FK,
  posted_at INTEGER NOT NULL,          -- when it hit the account
  amount_cents INTEGER NOT NULL,       -- negative = expense, positive = income
  currency TEXT NOT NULL,
  description TEXT,
  merchant TEXT,
  category_id TEXT FK,                 -- nullable until categorized
  invoice_id TEXT FK,                  -- nullable
  external_id TEXT,                    -- gocardless tx id, if any
  is_pending INTEGER DEFAULT 0,
  recurring_group_id TEXT,             -- ties Netflix charges together, etc.
  notes TEXT,
  created_at INTEGER NOT NULL,
  UNIQUE(account_id, external_id)      -- dedupe on re-sync
)

categories(
  id TEXT PK,
  user_id TEXT FK,                     -- null = default/global
  name_en TEXT NOT NULL,
  name_sk TEXT NOT NULL,
  icon TEXT,
  color TEXT,
  parent_id TEXT FK,                   -- self-ref for subcategories
  kind TEXT NOT NULL,                  -- 'expense' | 'income' | 'transfer'
  budget_monthly_cents INTEGER,
  sort_order INTEGER DEFAULT 0
)

rules(
  id TEXT PK,
  user_id TEXT FK,
  priority INTEGER NOT NULL,           -- lower = evaluated first
  match_field TEXT NOT NULL,           -- 'description' | 'merchant' | 'amount'
  match_op TEXT NOT NULL,              -- 'contains' | 'equals' | 'regex' | 'gt' | 'lt'
  match_value TEXT NOT NULL,
  action_category_id TEXT FK,
  is_active INTEGER DEFAULT 1,
  created_at INTEGER NOT NULL
)

bills(
  id TEXT PK,
  user_id TEXT FK,
  name TEXT NOT NULL,
  payee TEXT,
  amount_cents INTEGER NOT NULL,
  currency TEXT NOT NULL,
  category_id TEXT FK,
  cadence TEXT NOT NULL,               -- 'monthly' | 'quarterly' | 'yearly' | 'once'
  due_day INTEGER,                     -- 1-31 for recurring
  next_due INTEGER NOT NULL,           -- always the next occurrence
  autopay INTEGER DEFAULT 0,
  source_invoice_id TEXT FK,           -- nullable
  status TEXT DEFAULT 'active',        -- 'active' | 'paused' | 'archived'
  created_at INTEGER NOT NULL
)

bill_payments(                         -- history of when a bill was actually paid
  id TEXT PK,
  bill_id TEXT FK,
  paid_at INTEGER NOT NULL,
  amount_cents INTEGER NOT NULL,
  transaction_id TEXT FK,              -- matched bank transaction, if any
  created_at INTEGER NOT NULL
)

-- ── Invoices ──
invoices(
  id TEXT PK,
  user_id TEXT FK,
  r2_key TEXT NOT NULL,                -- 'users/{user_id}/invoices/{ulid}.pdf'
  original_filename TEXT,
  mime_type TEXT,
  extracted_json TEXT,                 -- raw Claude API response, JSON stringified
  vendor TEXT,
  amount_cents INTEGER,
  currency TEXT,
  invoice_number TEXT,
  issue_date INTEGER,
  due_date INTEGER,
  detected_language TEXT,
  status TEXT DEFAULT 'pending_review',-- 'pending_review' | 'confirmed' | 'rejected'
  bill_id TEXT FK,                     -- linked bill after confirmation
  created_at INTEGER NOT NULL
)

-- ── Investments (v2) ──
holdings(                              -- current position snapshot
  id TEXT PK,
  user_id TEXT FK,
  account_id TEXT FK,                  -- links to an 'investment' account
  symbol TEXT NOT NULL,
  name TEXT,
  quantity REAL NOT NULL,              -- float ok here; not money
  avg_cost_cents INTEGER NOT NULL,
  currency TEXT NOT NULL,
  last_price_cents INTEGER,
  last_price_at INTEGER,
  UNIQUE(account_id, symbol)
)

trades(
  id TEXT PK,
  user_id TEXT FK,
  account_id TEXT FK,
  symbol TEXT NOT NULL,
  side TEXT NOT NULL,                  -- 'buy' | 'sell'
  quantity REAL NOT NULL,
  price_cents INTEGER NOT NULL,
  currency TEXT NOT NULL,
  fee_cents INTEGER DEFAULT 0,
  executed_at INTEGER NOT NULL,
  broker TEXT NOT NULL,
  imported_from TEXT,                  -- 'csv' | 'manual'
  created_at INTEGER NOT NULL
)

watchlist(
  id TEXT PK,
  user_id TEXT FK,
  symbol TEXT NOT NULL,
  added_at INTEGER NOT NULL,
  UNIQUE(user_id, symbol)
)

-- ── Reminders & notifications ──
reminders(
  id TEXT PK,
  user_id TEXT FK,
  kind TEXT NOT NULL,                  -- 'bill_due' | 'low_balance' | 'dca_scheduled' | 'reconsent_needed'
  ref_type TEXT,                       -- 'bill' | 'account' | etc.
  ref_id TEXT,
  scheduled_for INTEGER NOT NULL,
  sent_at INTEGER,
  dismissed_at INTEGER,
  created_at INTEGER NOT NULL
)

push_subscriptions(
  id TEXT PK,
  user_id TEXT FK,
  endpoint TEXT NOT NULL,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  user_agent TEXT,
  created_at INTEGER NOT NULL
)

-- ── Settings ── (created in Phase 0; the settings page needs somewhere to
-- persist locale, and adding the forecast columns now avoids a second
-- migration in Phase 1)
user_settings(
  user_id TEXT PK FK,
  buffer_cents INTEGER DEFAULT 20000,  -- €200 safety buffer
  forecast_horizon_days INTEGER DEFAULT 30,
  reminder_days_before_bill INTEGER DEFAULT 3,
  notif_bill_due INTEGER DEFAULT 1,
  notif_low_balance INTEGER DEFAULT 1,
  notif_dca INTEGER DEFAULT 0,
  updated_at INTEGER NOT NULL
)
```

**Money handling rule:** all monetary amounts in integer cents (`_cents` suffix). Never floats for money. Currency conversion only at display time for reporting, never for storage. Amounts enter the system only through `parseMoneyToCents()`, which parses the digits directly — `tests/unit/money.test.ts` carries the case (`1.005`) where routing through a float rounds the wrong way.

**Date handling rule:** anything the forecast reasons about is a `CalendarDate` (`YYYY-MM-DD`), not a timestamp — see §12.2.

**Deviations recorded in Phase 0:**

1. **`magic_links` → `verifications`.** Better Auth's magic-link plugin issues and consumes its own tokens in a `verification` model. Hand-rolling `magic_links` would mean reimplementing the plugin for no gain. The plan's security requirements survive intact (§15): the token is still 32-byte hex, single-use and 15-minute TTL.
2. **`accounts` → `auth_accounts` for the Better Auth table.** The plan already claims `accounts` for bank accounts. Better Auth's provider-link table is prefixed so both can coexist.
3. **Column names are snake_case, TS keys camelCase.** Better Auth addresses columns by their JS key; Drizzle maps them to the snake_case column names the plan specifies.

## 9. File / folder structure

The app lives at the repository root (the repo *is* the app; there is no nested `finance-app/` directory).

```
stacker/
├── PLAN.md                           # this file
├── README.md
├── package.json
├── tsconfig.json
├── next.config.mjs
├── wrangler.jsonc                    # Cloudflare config
├── open-next.config.ts               # Cloudflare adapter config
├── components.json                   # shadcn/ui registry config
├── drizzle.config.ts
├── vitest.config.ts
├── .env.example
├── .dev.vars.example                 # local Worker vars (see §10)
│
├── app/
│   ├── layout.tsx                    # root layout, providers, PWA meta
│   ├── globals.css                   # Tailwind v4 theme tokens
│   ├── manifest.ts                   # PWA manifest (dynamic, localized)
│   ├── favicon.ico
│   │
│   ├── (auth)/
│   │   ├── layout.tsx                # bounces signed-in visitors
│   │   ├── login/page.tsx
│   │   └── verify/page.tsx           # magic link error landing
│   │
│   ├── (app)/                        # authenticated group
│   │   ├── layout.tsx                # requires session, renders nav
│   │   ├── page.tsx                  # DASHBOARD = forecast
│   │   ├── transactions/page.tsx
│   │   ├── bills/page.tsx
│   │   ├── invoices/                 # Phase 3
│   │   ├── accounts/page.tsx
│   │   ├── categories/page.tsx       # Phase 1
│   │   ├── investments/              # Phase 4
│   │   └── settings/page.tsx
│   │
│   ├── actions/
│   │   └── locale.ts                 # server action: switch language
│   │
│   └── api/
│       ├── auth/[...all]/route.ts
│       ├── webhooks/gocardless/route.ts
│       ├── invoices/upload/route.ts
│       ├── invoices/[id]/extract/route.ts
│       ├── push/subscribe/route.ts
│       └── cron/
│           ├── sync-banks/route.ts
│           ├── run-reminders/route.ts
│           └── refresh-prices/route.ts
│
├── components/
│   ├── ui/                           # shadcn primitives
│   ├── auth/LoginForm.tsx
│   ├── nav/AppNav.tsx
│   ├── settings/LocaleSwitcher.tsx
│   ├── forecast/                     # Phase 1
│   │   ├── SafeToSpendCard.tsx
│   │   ├── ForecastChart.tsx
│   │   └── UpcomingBillsList.tsx
│   ├── transactions/
│   ├── invoices/
│   └── investments/
│
├── lib/
│   ├── db/
│   │   ├── schema.ts                 # Drizzle schema
│   │   ├── client.ts                 # D1 client factory
│   │   └── migrations/               # Drizzle-generated, applied by wrangler
│   ├── auth/
│   │   ├── config.ts                 # Better Auth instance (per request)
│   │   ├── client.ts                 # browser auth client
│   │   ├── email.ts                  # magic-link delivery
│   │   └── session.ts                # getSession / requireSession
│   ├── gocardless/                   # Phase 2
│   ├── ocr/                          # Phase 3
│   ├── forecast/                     # Phase 1 — see §12
│   ├── categorization/               # Phase 1
│   ├── recurring/                    # Phase 2
│   ├── investments/                  # Phase 4
│   ├── notifications/                # Phase 3
│   ├── i18n/
│   │   ├── config.ts                 # locales, cookie name, Intl tags
│   │   ├── request.ts                # next-intl request config
│   │   └── locales/{en,sk}.json
│   ├── money.ts                      # cents ↔ display, currency formatting
│   ├── dates.ts                      # timezone-safe calendar helpers
│   ├── ids.ts                        # ULID generation
│   └── utils.ts
│
├── scripts/
│   └── generate-icons.mjs            # regenerates public/icons/*
│
├── public/
│   └── icons/                        # PWA icons (192, 512, maskable, apple)
│
└── tests/
    ├── unit/
    │   ├── money.test.ts
    │   ├── dates.test.ts
    │   ├── ids.test.ts
    │   ├── forecast.test.ts          # Phase 1 — core algorithm has tests
    │   └── categorization.test.ts    # Phase 1
    └── e2e/
        └── mvp-flow.spec.ts          # Phase 1 — login → import CSV → forecast
```

## 10. Environment variables

Two files, and the difference matters:

- **`.env.example` → `.env.local`** — read by the Next.js build and by tooling (drizzle-kit, wrangler).
- **`.dev.vars.example` → `.dev.vars`** — read by the *Worker runtime* under `next dev` and `wrangler dev`. Server-side code sees these. Putting a runtime secret only in `.env.local` will leave it `undefined` in a route handler.

Production secrets go in Cloudflare via `wrangler secret put`, never in `wrangler.jsonc`.

```bash
# ── Cloudflare (wrangler CLI only) ──
CF_ACCOUNT_ID=
CF_D1_DATABASE_ID=
CF_R2_BUCKET_NAME=stacker-invoices

# ── Auth ──
BETTER_AUTH_SECRET=                   # openssl rand -hex 32
BETTER_AUTH_URL=https://finance.example.dev

# ── Email (magic links + notifications) ──
MAGIC_LINK_TRANSPORT=resend           # "console" logs the link instead — dev only
RESEND_API_KEY=
MAGIC_LINK_FROM=Stacker <noreply@example.dev>

# ── GoCardless Bank Account Data (Phase 2) ──
GOCARDLESS_SECRET_ID=
GOCARDLESS_SECRET_KEY=

# ── Anthropic (OCR, Phase 3) ──
ANTHROPIC_API_KEY=

# ── Market data (pick one during Phase 4) ──
ALPHA_VANTAGE_API_KEY=
# FINNHUB_API_KEY=

# ── Web Push (VAPID, Phase 3) ──
NEXT_PUBLIC_VAPID_PUBLIC_KEY=         # npx web-push generate-vapid-keys
VAPID_PRIVATE_KEY=
VAPID_SUBJECT=mailto:you@example.dev
```

**Server code must read config via `lib/env.ts`, not `process.env`.** `wrangler dev` shims `.dev.vars` into `process.env`; `next dev` does not — there the values exist only on `getCloudflareContext().env`. A `process.env` read passes a Worker preview and then returns `undefined` in everyday development. `envVar()` prefers the Cloudflare context and falls back to `process.env`, so it is correct in both, plus deployed. Bindings (`DB`, `INVOICES`) are objects rather than strings and keep using `getCloudflareContext()` directly.

`MAGIC_LINK_TRANSPORT` exists because an OpenNext bundle reports `NODE_ENV=production` even under `wrangler dev` — so `NODE_ENV` cannot distinguish "local preview" from "deployed", and a dev-only email fallback keyed on it would be both broken locally and unsafe remotely. The flag lives in `.dev.vars`, which is gitignored and never uploaded.

## 11. i18n plan

- `next-intl` with `en` and `sk` message catalogs at `lib/i18n/locales/`.
- **No locale in the URL.** The active locale comes from a `LOCALE` cookie, written on sign-in from `users.locale` and by the settings toggle. A single-user app gains nothing from `/sk/...` routes.
- **Slovak-specific care areas:**
    - Number formatting: `1 234,56 €` not `€1,234.56` — handled by mapping `sk` → `sk-SK` in `lib/i18n/config.ts` and formatting through `lib/money.ts`.
    - Date format: `DD.MM.YYYY` default — `lib/dates.ts`.
    - Category names bilingual on same row (`name_en`, `name_sk`) so the same category ID works regardless of user locale
    - Invoice OCR prompt must include Slovak vocab (DPH, splatnosť, dodávateľ, IČO, IČ DPH)
    - Bank names use their native spelling (Slovenská sporiteľňa, not "Slovak Savings")

## 12. Cash flow forecast algorithm (MVP core)

The single most important piece of business logic. Everything else supports this.

### 12.1 Inputs

- Current balance of every non-archived, non-credit-card account (`accounts.balance_cents`, most recent)
- All active bills (`bills` where `status = 'active'`) with their `next_due` and `cadence`
- Historical transactions from the last 90 days for recurring-income detection
- User's `buffer_cents` and `forecast_horizon_days`

### 12.2 Algorithm

```
function computeForecast(userId, horizonDays):
    accounts = getActiveAccounts(userId)
    currentBalance = sum(accounts.balance_cents where kind != 'credit_card')

    scheduledBills = expandBillsIntoOccurrences(userId, today, today + horizonDays)
      // For each active bill, project every occurrence within the horizon
      // (monthly bill → up to N occurrences, quarterly → 1, etc.)

    expectedIncome = detectRecurringIncome(userId, today, today + horizonDays)
      // Naive v1: look at last 90 days, find income transactions repeating
      // monthly (±3 days tolerance), project them forward.

    dailyBalances = []
    runningBalance = currentBalance
    for day in [today .. today + horizonDays]:
        for event in scheduledBills where event.date == day:
            runningBalance -= event.amount_cents
        for event in expectedIncome where event.date == day:
            runningBalance += event.amount_cents
        dailyBalances.push({ date: day, balance: runningBalance })

    return {
        currentBalance,
        dailyBalances,
        minBalance: min(dailyBalances),
        minBalanceDate: date where balance = min,
        breachesBuffer: any day where balance < userBuffer,
        upcomingBills: scheduledBills,
        expectedIncome,
    }
```

**Implementation note for Phase 1:** the loop runs over `CalendarDate` (`YYYY-MM-DD`) values from `lib/dates.ts`, not `Date` objects. A bill due "on the 15th" is a statement about the user's local calendar; walking UTC instants makes it land on the 14th for anyone east of UTC and drift by an hour across DST. `addMonths` already clamps a day-31 bill to the end of a short month, which is how standing orders actually behave.

### 12.3 Safe-to-spend

```
function safeToSpend(userId):
    balance = sum(current balances excluding credit_card accounts)
    nextPaycheck = firstExpectedIncomeAfter(today)
    billsBeforeNextPaycheck = sum(bills.amount where next_due < nextPaycheck.date)
    buffer = userSettings.buffer_cents
    return balance - billsBeforeNextPaycheck - buffer
```

If no next paycheck is detectable (edge case), use `today + 30 days` as horizon.

### 12.4 Edge cases to handle explicitly

- No recurring income detected → safe-to-spend uses 30-day window as fallback and shows a "we don't yet know your income pattern — add manually" hint.
- Multi-currency accounts → forecast is per primary currency; foreign-currency accounts converted at last known rate with a "conversion approximate" note.
- Credit card accounts → excluded from balance but their statement due dates included as bills.
- Bill due date falls on a weekend/holiday → we assume payment on the calendar date; user can override per bill.

### 12.5 Testing

Unit tests for `forecast/engine.ts` are non-negotiable — this is the piece users trust with real numbers. Cover: monthly bill projection, mid-horizon paycheck, buffer breach detection, multi-account aggregation, timezone edge cases (bill due at midnight Bratislava time).

The timezone groundwork is already tested in `tests/unit/dates.test.ts` (DST boundaries, month-end clamping, midnight-in-Bratislava round trips) so Phase 1's forecast tests can build on primitives that are known good.

## 13. Auto-categorization

### 13.1 Rules engine (v1)

- Ordered by `priority` ascending.
- On new transaction, evaluate rules in order, first match wins.
- If no rule matches, transaction is left uncategorized and shows in an "Uncategorized" queue on the dashboard.

### 13.2 Default rule seed

Ship with a starter set based on common Slovak merchants:

- `description contains "TESCO"` → Groceries
- `description contains "LIDL"` → Groceries
- `description contains "KAUFLAND"` → Groceries
- `description contains "SPOTIFY"` → Subscriptions
- `description contains "NETFLIX"` → Subscriptions
- `description contains "SPP"` → Utilities
- `description contains "ZSE"` → Utilities
- `description contains "BOLT" or "UBER"` → Transport
- (extend during development based on user's actual data)

### 13.3 Learning (v2, deferred)

When user manually categorizes an uncategorized transaction, offer: "Always categorize transactions matching '{merchant}' as {category}?" — one-click rule creation.

## 14. PWA + push notifications

### 14.1 PWA

- `app/manifest.ts` exports the web manifest dynamically (localized name/description). **Done in Phase 0.**
- Icons are generated by `scripts/generate-icons.mjs` — no native image dependency in the build.
- Service worker (via `@serwist/next` or hand-rolled) handles:
    - Offline shell (nav + last-cached dashboard data)
    - Cache-first for `/icons/*`, `/manifest`, `_next/static/*`
    - Network-first for API routes
- Install prompts:
    - Android: browser handles.
    - iOS: no automatic prompt — settings page includes "Install on iPhone" instructions (Share → Add to Home Screen). **Done in Phase 0.**

### 14.2 Push notifications

- Cloudflare Cron trigger runs `/api/cron/run-reminders` hourly.
- Reminder scheduler queries `reminders` where `scheduled_for <= now AND sent_at IS NULL`.
- For each, look up user's `push_subscriptions`, send via `web-push`.
- Handle 410 Gone responses by deleting expired subscriptions.
- iOS gotcha: push only works on **installed PWAs**, iOS 16.4+. Detect and surface "install to home screen first" if user tries to enable push on iOS Safari.

## 15. Security & privacy

- **All data user-scoped.** Every query includes `WHERE user_id = :currentUserId`. Wrap DB access in a helper that enforces this — no raw `db.select` in route handlers. *(Phase 1: add `lib/db/scoped.ts` once there are user-owned tables to scope. Phase 0's only user-scoped write goes through `requireSession()`.)*
- **R2 objects** stored under `users/{user_id}/...` prefix. Access only via signed URLs generated server-side after auth check.
- **GoCardless tokens** stored encrypted in D1 (envelope encryption via a KEK in Cloudflare secrets).
- **Magic link tokens** are 32-byte hex, single-use, 15-minute TTL — and **stored hashed** (SHA-256), so a D1 leak does not hand over live sign-in links. Verified in Phase 0: replaying a redeemed token returns `INVALID_TOKEN`.
- **No third-party analytics.** No Sentry/PostHog/GA. If we want error tracking later, self-hosted.
- **Backups:** weekly D1 export → R2 bucket, retained 8 weeks. Cron job.
- **Data export:** settings page has "Export all my data" — dumps everything as JSON zip.
- **Data deletion:** settings page has "Delete my account" — hard-deletes user + cascades to all owned rows + purges R2 objects with that user prefix. *(Schema already declares `ON DELETE CASCADE` from every identity table to `users`.)*

## 16. Development phases (build order)

Do these top to bottom. Don't skip.

### Phase 0 — Foundation ✅ (code complete)

- [x] Repo init, Next.js 15 App Router, TypeScript strict, Tailwind, shadcn
- [x] Wrangler config, D1 database + R2 bucket **declared** (provisioning is a manual step — see below)
- [x] Drizzle setup, first migration with `users`, `sessions`, `auth_accounts`, `verifications`, `user_settings`
- [x] Better Auth with magic link, Resend for email
- [x] `next-intl` scaffolding, EN + SK message files
- [x] Root layout, nav, empty dashboard page, settings page
- [ ] Deploy to Cloudflare Workers, custom domain optional

- **Done when:** you can visit the URL, get a magic link email, log in, see an empty dashboard with EN/SK toggle working.

**Phase 0 verification (run against `wrangler dev` on the built Worker, local D1):**

| Check | Result |
|---|---|
| `npm run typecheck` | clean |
| `npx vitest run` | 45 passed |
| `npm run build` / `opennextjs-cloudflare build` | both succeed |
| Migration applies to D1 | 11 statements OK |
| Unauthenticated `/` | 307 → `/login` |
| `POST /api/auth/sign-in/magic-link` | 200, 64-char hex token issued |
| Redeeming the link | 302 → `/`, session cookie set |
| Dashboard with session | 200, greets the user |
| Replaying the same token | 302 → `/verify?error=INVALID_TOKEN` |
| User row | ULID PK, `locale=en`, `timezone=Europe/Bratislava`, `currency_primary=EUR` |
| EN→SK toggle | `<html lang>` and all nav/page copy switch, persists across navigation |
| Manifest | localized description, icons served |

The table above was originally run only against `wrangler dev` on the built Worker. It has since been re-run against `next dev` as well, which is what surfaced the `process.env` / `.dev.vars` split now handled by `lib/env.ts`. **Verify both local commands** — they do not share an environment model.

**Still outstanding — needs your Cloudflare account (no credentials in the build environment):**

1. `npx wrangler d1 create stacker-db` → paste the id into `wrangler.jsonc`.
2. `npx wrangler r2 bucket create stacker-invoices`.
3. `npm run db:migrate:remote`.
4. `wrangler secret put BETTER_AUTH_SECRET` / `BETTER_AUTH_URL` / `RESEND_API_KEY` / `MAGIC_LINK_FROM`.
5. `npm run deploy`, then re-run the table above against the real URL.

See README "Provisioning Cloudflare" for the copy-pasteable version.

### Phase 1 — MVP: Cash Flow Forecast ✅ (code complete)

- [x] Schema: `accounts`, `transactions`, `categories`, `rules`, `bills`, `bill_payments`
- [x] `lib/db/scoped.ts` — user-scoping helper (§15)
- [x] Accounts CRUD (manual only, no bank sync yet)
- [x] CSV import — mapper UI for date / amount / description columns, with a live preview
- [x] Categories: seed default set (bilingual)
- [x] Rules engine + default rules seed (51 rules, Slovak merchants)
- [x] Bills CRUD (manual entry, mark-paid, pause)
- [x] Forecast engine (`lib/forecast/engine.ts`) with unit tests
- [x] Dashboard: SafeToSpendCard, ForecastChart (30-day), UpcomingBillsList
- [x] Settings page: buffer amount and forecast horizon
- [x] Design system — see "Design" below
- [ ] Service worker + offline shell; open question §17.1 (deferred to Phase 1.5)
- [ ] Playwright e2e as a committed spec — the flow is verified by a driven
      browser run, but not yet checked in as `tests/e2e/mvp-flow.spec.ts`
- **Done when:** all 8 criteria in §5.2 are met.

**Phase 1 verification** (driven through a real browser against `next dev` on
local D1, with a generated 3-month Slovak bank CSV — semicolons, `DD.MM.YYYY`,
comma decimals, a bank preamble):

| §5.2 criterion | Result |
|---|---|
| 1. Magic-link sign in | ✅ (Phase 0) |
| 2. Two manual accounts | ✅ Bežný účet €1,240 + Sporenie €3,500 |
| 3. Import a 3-month CSV | ✅ 77 rows, 72 auto-categorized (93%) |
| 4. Five recurring bills | ✅ incl. one quarterly |
| 5. Safe-to-spend matches a hand calculation | ✅ €4,740.00 − €896.19 − €200.00 = **€3,643.81** |
| 6. Chart dips on bill due dates | ✅ dips on the 1st/3rd/5th/8th/12th, jumps on payday |
| 7. Installable PWA | ✅ manifest + icons (offline shell still to come) |
| 8. Cloudflare cost | ✅ €0 — nothing deployed yet |

Income detection found the salary unaided: "income of about €2,150.00 around
the 15th each month", from the imported statement alone.

**Deviations and decisions recorded in this phase:**

1. **Per-user categories instead of NULL globals** (§8). The plan sketched
   `user_id NULL` for a shared default set. Each user now gets their own seeded
   copies, so categories are editable (rename, recolour, budget) and — more
   importantly — every owned table has a non-null `user_id`, leaving the §15
   scoping rule with no exceptions.
2. **D1 allows only 100 bound parameters per query.** Far below SQLite's own
   999, and low enough that the 15-row category seed exceeded it on first run.
   `lib/db/chunk.ts` chunks by parameter budget (`rows × columns`) rather than
   row count; `tests/unit/chunk.test.ts` guards it.
3. **`transactions.posted_on` is a `TEXT` calendar date**, not an INTEGER
   timestamp as §8 sketched. The forecast is a calendar projection (§12.2), and
   storing an instant would mean converting back through a timezone on every
   read — the exact operation that slides a bill onto the wrong day.
4. **A theme toggle was added** (system / light / dark), cookie-driven and
   resolved server-side so there is no flash. Not in the original plan; it is
   two files and the palette already had a validated dark mode.

**Design** — the app has a visual language now, documented so later phases stay
consistent:

- **"Ledger": warm paper and ink, with colour reserved for money.** Most
  fintech UI is cold grey-blue with red/green on every row; a wall of red on
  your own spending is stressful and stops carrying meaning. Here the page is
  paper, text is ink, income wears the accent, ordinary spending stays ink, and
  red appears only when something is genuinely wrong.
- **Every colour is validated, not eyeballed.** The accent (`#0a7f66` light /
  `#28a988` dark) clears the lightness band, chroma floor and 3:1 surface
  contrast in both modes; all text pairs clear WCAG AA. Dark mode is a selected
  set of steps for the dark surface, not an inverted light palette.
- **One typeface, Manrope, including the hero figure** — a serif or display
  face on a money number reads as decoration. `latin-ext` is required for
  Slovak diacritics.
- **Motion is one easing and three durations**, with a real
  `prefers-reduced-motion` path (the hero figure's tween is skipped outright,
  not just shortened).
- **The chart follows the data-viz rules**: single series so no legend, ~10%
  area wash, 2px line, hairline gridlines, a threshold reference line rather
  than a second series, and a domain that does not force a zero baseline (it
  plots a level, not a magnitude). The buffer line is dropped when it sits far
  from the data, since it would otherwise squash the series into a corner.

### Phase 2 — Bank sync (target: ~1 week)

- [ ] GoCardless client wrapper
- [ ] "Link bank" flow: institution picker → consent redirect → callback → account import
- [ ] Transaction sync (initial + incremental)
- [ ] Dedup against manually-imported CSVs (same-date + same-amount + description similarity)
- [ ] Cron job every 6h + manual "Sync now" button
- [ ] Re-consent flow when requisition expires
- [ ] Recurring transaction detection

### Phase 3 — Invoice OCR + reminders (target: ~1 week)

- [ ] R2 upload endpoint with size/type validation
- [ ] Claude API OCR service with EN + SK prompt
- [ ] Invoice review UI (side-by-side: image + extracted form fields, editable)
- [ ] "Create bill from invoice" flow
- [ ] Web Push subscription flow
- [ ] Reminder scheduler + cron
- [ ] Notification prefs in settings

### Phase 4 — Investments (target: ~2 weeks)

- [ ] Schema: `holdings`, `trades`, `watchlist`
- [ ] XTB CSV importer with column auto-detection (EN + SK headers)
- [ ] Manual trade entry
- [ ] Portfolio view: current positions, cost basis, unrealized P/L, allocation donut
- [ ] Market data client, price cache, daily refresh cron
- [ ] Watchlist
- [ ] DCA scheduler: user defines "buy €X of Y every Zth" → reminders + one-tap "I did it" logging
- [ ] Beginner content: tooltip glossary (P/E, ETF, dividend yield, expense ratio) with EN/SK translations
- [ ] Concentration warnings ("your top position is X% of portfolio")
- [ ] Simple risk-profile quiz (once, stored on user)

### Phase 5 — Family sharing + insights (target: ~2 weeks)

- [ ] `households` table + membership
- [ ] Invite flow (email → magic link → auto-join household)
- [ ] Shared accounts / bills concept
- [ ] Per-user vs household forecast view
- [ ] Insights page: category trends, savings rate, net worth over time
- [ ] Export to CSV / PDF for accountant

### Phase 6+ — Nice-to-haves

- Learning mode for auto-categorization (see §13.3)
- Debt/loan tracker
- Multi-currency reporting
- Receipt archive (attach photos to arbitrary transactions)
- Widgets on iOS/Android home screen (limited by PWA capabilities)

## 17. Open questions (revisit as we go)

1. **Framework for PWA service worker:** `@serwist/next` vs hand-rolled. Deferred again, now to Phase 1.5 — the manifest, icons and install instructions ship without one, and Phase 1's value was in the forecast being correct rather than cached. `@serwist/next@9` declares `next >=14`, so it remains a live option. Do this before Phase 2: offline read-only viewing is an MVP promise (§5.1) and is the last unticked box.
2. **Market data provider:** Alpha Vantage vs Finnhub. Decide during Phase 4 based on ETF ticker coverage for what you actually hold.
3. **Family sharing model:** "household" (shared vault) vs "invite to my accounts" (per-account sharing). Decide during Phase 5 after using MVP for a while.
4. **DPH / tax categorization:** should we tag business-relevant expenses now, or add later if you go freelance/self-employed?
5. **Backup encryption:** are D1 exports encrypted at rest in R2, or do we add app-level encryption? Depends on threat model.
6. **AI-assisted insights:** e.g. "you spent 40% more on eating out this month" — worth building or feels intrusive? Try in v3 as opt-in.
7. **`npm audit` noise.** Seven advisories, all transitive inside Next's own toolchain (`postcss`, `sharp`) and drizzle-kit's bundled esbuild. None reachable at runtime on Workers; none fixable without downgrading Next. Recheck each phase and drop this entry when upstream ships.

## 18. Working with Claude Code

- **First message to Claude Code:** "Read PLAN.md, then start Phase 0."
- Claude Code should keep this file open and update it (checkboxes, decisions, discovered constraints) as it works.
- **Commit style:** conventional commits (`feat:`, `fix:`, `chore:`, `refactor:`), one phase = one branch merged at end of phase.
- **After each phase, run the phase's "Done when" check manually before starting the next.**
- If Claude Code is asked to add a feature not in this plan, it should propose adding it here first, mark which phase, then implement.

---

*End of plan. Update as reality collides with the plan — it will.*
