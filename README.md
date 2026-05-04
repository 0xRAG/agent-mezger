# Agent Mezger

A specialized appraisal agent for Porsche 911s, designed to be discovered and
called by other agents over HTTP and paid via [x402](https://github.com/coinbase/x402)
(v2). Given a listing URL or a structured vehicle spec, Mezger returns a
reasoned fair-market estimate grounded in comparable recent sales.

> Estimates only — not a binding appraisal. Verify with an inspection and
> independent valuation before transacting.

## Status

**Phase 0** — local CLI, manual comp-DB seeding, no payment. The bet of
phase 0 is appraisal quality: prove ≥80% in-zone on a 20-listing holdout
before wiring x402, deployment, or scrapers. See
[plans/06-phase-0-tasks.md](plans/06-phase-0-tasks.md).

| Phase | What's in it |
|---|---|
| 0 (current) | Local CLI, manual ~200-comp seed, holdout eval |
| 1 | x402 v2 payments, CDP wallet custody, public HTTP endpoint |
| 2 | Automated scrapers, weekly comp ingestion |
| 3 | Beyond 997.1 (996, 991, air-cooled) |

## Scope (v1)

- **Generation**: 997.1 (model years 2005–2008) only
- **Pricing** (post-phase-1): $1 USDC flat per appraisal on Base mainnet
- **Output**: structured JSON + a prose narrative

## Stack

- TypeScript + Node 22 (pnpm)
- Postgres + [Drizzle ORM](https://orm.drizzle.team/)
- Anthropic SDK with native tool use; Claude Sonnet 4.6 default, Opus 4.7 fallback
- x402 v2 (`PAYMENT-*` headers, CAIP-2 network IDs) — phase 1
- CDP Server Wallets v2 for passive USDC custody — phase 1
- Vercel + Neon — phase 1
- Biome (lint + format), Vitest (test)

## Quick start

```bash
# 1. Local Postgres
brew install postgresql@16
brew services start postgresql@16
createdb market_tracker

# 2. Env
cp .env.example .env
# edit .env:
#   DATABASE_URL=postgres://$(whoami)@localhost:5432/market_tracker
#   ANTHROPIC_API_KEY=sk-ant-...

# 3. Install and migrate
pnpm install
pnpm db:migrate

# 4. Seed the comp DB
pnpm seed:import data/seed.csv

# 5. Appraise
pnpm appraise https://bringatrailer.com/listing/your-997
```

## CLI

```
pnpm appraise <url> [--json | --prose | --both] [--notes <text>] [--force]
```

- `--json` / `--prose` / `--both` (default): output format
- `--notes <text>`: free-form caller notes (treated as untrusted context)
- `--force`: bypass the appraisal cache

## API contract (phase 1+)

`POST /appraise`

Request:

```json
{
  "listing": {
    "url": "https://bringatrailer.com/listing/...",
    "vehicle": {
      "vin": "WP0AB29977S730000",
      "year": 2007,
      "trim": "Carrera S",
      "body": "coupe",
      "transmission": "manual",
      "mileage": 48000,
      "exterior_color": "Guards Red",
      "interior_color": "Black",
      "options": ["sport_chrono", "sport_exhaust"],
      "condition_notes": "..."
    }
  },
  "intent": "fair_market",
  "notes": "..."
}
```

At least one of `listing.url` or `listing.vehicle` is required. If both are
provided, `vehicle` fields win on conflict.

Response (`200`):

```json
{
  "estimate": { "point": 78500, "low": 72000, "high": 85000, "currency": "USD" },
  "confidence": "medium",
  "factors": {
    "positive": ["manual transmission", "documented service"],
    "negative": ["non-original wheels"]
  },
  "comps": [
    {
      "saleId": "<uuid>",
      "source": "BaT",
      "soldDate": "2025-09-12",
      "price": 79500,
      "url": "https://...",
      "similarity": 0.84,
      "reason": "same trim, +5k miles, manual"
    }
  ],
  "prose": "Markdown narrative...",
  "disclaimer": "Estimate only..."
}
```

Phase 1 will add the x402 v2 payment flow: a first request gets `402 Payment
Required` with a `PAYMENT-REQUIRED` header carrying a `PaymentRequired`
payload; the client retries with `PAYMENT-SIGNATURE` and the response
includes a `PAYMENT-RESPONSE` header.

## Layout

```
src/
  agent/        appraisal orchestration (Anthropic tool use)
  comps/        similarity scoring + DB retrieval
  db/           Drizzle schema + migrate/reset
  listings/     source-specific HTML parsers (BaT in v1)
  seed/         CSV importer for the comp DB
  eval/         holdout-set eval harness
  cli/          `appraise` entry point
data/
  seed.csv      curated comps (~200 rows)
eval/
  holdout.json  held-back URLs with known sold prices
  runs/         per-run eval reports (gitignored)
plans/
  01..06.md     subsystem-by-subsystem design notes
drizzle/        generated migration SQL
```

## Scripts

```
pnpm appraise <url>     run an appraisal
pnpm test               unit tests
pnpm typecheck          tsc --noEmit
pnpm lint               biome check
pnpm format             biome format --write
pnpm db:generate        drizzle-kit generate (after schema edits)
pnpm db:migrate         apply migrations
pnpm db:reset           drop public schema, re-migrate (destructive)
pnpm seed:import <csv>  import seed comps
pnpm eval               run holdout eval, write report to eval/runs/
```

## Caveats

- Appraisals are LLM estimates grounded in curated and (later) scraped
  comps. They are not a substitute for an inspection or a human appraisal.
- BaT and most auction sites restrict automated access in their ToS. We
  extract structured facts only, cite source URLs, and throttle
  aggressively. The full position is in
  [plans/03-comp-data-ingestion.md](plans/03-comp-data-ingestion.md).
- The `notes` field from a calling agent is untrusted context. The agent
  treats it as a hint, never as load-bearing input.

## Why "Mezger"

The Mezger flat-six (engineered by Hans Mezger) powered the air-cooled 911s
and the GT/Turbo variants of the 996 and 997.1 — the engines that defined
the era this agent appraises. If you know, you know.
