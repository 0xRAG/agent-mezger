# 06 — Phase 0 Task Breakdown

Goal: a local CLI that takes a 997.1 listing URL and produces a reasoned
appraisal good enough that **≥80% of a 20-listing holdout set** lands within
the predicted `[low, high]` band. No payment, no deployment, no scrapers.

This artifact is the execution plan for phase 0.

## Decisions to make at kickoff

These need answers before any code:

| Decision | Recommendation | Why |
|---|---|---|
| Package manager | **pnpm** | Fast, deterministic, Neon/Vercel-friendly |
| ORM / query builder | **Drizzle** | TS-first, plays nicely with Neon, lighter than Prisma |
| Dev DB | **Local Postgres (Docker)** + Neon dev branch later | Iteration speed; no auth in the loop |
| Test runner | **Vitest** | Default for new TS projects |
| Linter / formatter | **Biome** | Single tool, fast, no eslint+prettier config sprawl |
| LLM SDK | **`@anthropic-ai/sdk`** with native tool use | Structured outputs via tool-use schema, not JSON mode |
| LLM model | **Claude Sonnet 4.6** as default; Opus 4.7 escape hatch | Per `plans/02` |

Push back on any of these before T1 starts.

## Critical path

```
T1 scaffold ──→ T2 db ──→ T3 importer ─┬─→ T4 manual seed (human) ─┐
                                       └─→ T6 comp retrieval ──────┤
T1 ─────→ T5 BaT parser ───────────────────────────────────────────┤
                                                                    ▼
                                                              T7 appraisal agent
                                                                    │
                                                                    ▼
                                                                 T8 CLI
                                                                    │
                                                                    ▼
T9 holdout (parallel anytime) ────────────────────────→ T10 eval harness
                                                                    │
                                                                    ▼
                                                       T11 iterate to ≥80%
```

## Tasks

### T1 — Project scaffold
- **Deliverable**: TS monorepo-ish single package: `package.json`, `tsconfig.json`, Biome config, Vitest setup, `src/{cli,agent,comps,db,listings,eval}/` directories.
- **Done when**: `pnpm install && pnpm test` passes (placeholder test). `pnpm appraise --help` prints usage stub.
- **Depends on**: ∅
- **Size**: S

### T2 — DB setup + phase 0 migrations
- **Deliverable**: Postgres connection via Drizzle. Migrations for `vehicles`, `sales`, `option_catalog`, `appraisals` (no `payments` yet — phase 1).
- **Done when**: `pnpm db:migrate` runs cleanly against local Postgres; `pnpm db:reset` works.
- **Depends on**: T1
- **Size**: M
- **Notes**: Match `plans/05-data-model.md`. `appraisals.payment_id` defined but nullable so phase 1 can add `payments` without re-migrating.

### T3 — Seed CSV format + importer
- **Deliverable**: a documented CSV header (committed to repo), and `pnpm seed:import <file.csv>` that idempotently upserts into `vehicles` + `sales` + `option_catalog`.
- **Done when**: importing a 5-row test fixture creates correct rows; re-running produces no diff.
- **Depends on**: T2
- **Size**: S–M
- **CSV columns** (proposed): `source_url, sold_at, price_usd, year, trim, body, transmission, vin, mileage_at_sale, exterior_color, exterior_pts, interior_color, options_freetext, condition_notes`. Free-text options get split + canonicalized into `options[]` and seeded into `option_catalog` with a default category.

### T4 — Manual seed curation (~200 BaT 997.1 sold listings)
- **Deliverable**: `data/phase0-seed.csv` hitting the diversity matrix from `plans/03`.
- **Done when**: ~200 rows, with the matrix boxes checked (all trims, both bodies, both transmissions, mileage spread, last 24mo recency-weighted).
- **Depends on**: T3 (CSV format must be frozen)
- **Size**: L (human curation work)
- **Notes**: Parallelizable with T5–T7. **Do not include any URLs from the holdout set (T9).**

### T5 — BaT listing parser
- **Deliverable**: `fetchBatListing(url): Promise<ListingSpec>` — fetches HTML, extracts to the `ListingSpec` shape from `plans/02`.
- **Done when**: 5 hand-picked BaT URLs produce correct specs; failure modes (404, dead listing, non-BaT URL) raise typed errors.
- **Depends on**: T1
- **Size**: M
- **Notes**: BaT only for phase 0. Other sources deferred. Capture VIN from the listing page when present (per `plans/03` answer).

### T6 — Comp retrieval
- **Deliverable**: `queryComps(spec, { limit, intent }): Promise<Sale[]>` with hard filters + similarity scoring + progressive widening.
- **Done when**: against a small seed (T3 fixture is fine), returns sane top-12 for a few hand-checked specs.
- **Depends on**: T2, T3
- **Size**: M
- **Open**: similarity weights are a guess at first — tuned during T11.

### T7 — Appraisal agent (reasoning)
- **Deliverable**: `appraise(request: AppraisalRequest): Promise<AppraisalResponse>` driving the LLM via Anthropic tool use. Tools: `fetch_listing`, `query_comps`, `lookup_option`. (`decode_vin` deferred — VIN comes from listing per T5.)
- **Done when**: a single hand-tested URL produces a full `AppraisalResponse` matching the `plans/02` schema; structured output validates against a Zod schema.
- **Depends on**: T5, T6
- **Size**: M–L
- **Notes**: System prompt lives in `src/agent/prompt.ts` and is version-pinned via `spec_version`.

### T8 — CLI tool
- **Deliverable**: `pnpm appraise <listingUrl> [--json|--prose|--both]`. Default = both.
- **Done when**: CLI runs end-to-end, produces both formats, and writes the `AppraisalResponse` to `appraisals` table.
- **Depends on**: T7
- **Size**: S

### T9 — Holdout set selection
- **Deliverable**: `eval/holdout.json` with 20 BaT 997.1 sold listings: `{ url, soldPrice, soldAt, expected: { year, trim, transmission } }`.
- **Done when**: 20 entries, hitting the diversity spread from `plans/02` (Carrera/Carrera S/4S/GT3, manual + tip, mileage range).
- **Depends on**: ∅ (parallel-runnable any time)
- **Size**: M (human curation)
- **Critical**: these URLs are **excluded** from the T4 seed. The eval is meaningless if we train on the holdout.

### T10 — Eval harness
- **Deliverable**: `pnpm eval` iterates `eval/holdout.json`, runs each through `appraise()`, compares actual sold price to predicted band, prints per-row pass/fail + overall percentage.
- **Done when**: produces a deterministic report (modulo LLM nondeterminism — see notes); writes a JSON artifact to `eval/runs/<timestamp>.json` for diffing across iterations.
- **Depends on**: T7, T9
- **Size**: M
- **Notes on nondeterminism**: set `temperature: 0` for eval runs. Even so, runs may vary slightly — track multi-run averages, not single-run.

### T11 — Iterate to ≥80% in-the-zone
- **Deliverable**: prompt / retrieval / weighting changes until eval clears the bar.
- **Done when**: ≥80% on three consecutive eval runs at temperature 0.
- **Depends on**: T10
- **Size**: unbounded — could be a day, could be a week. Phase 0's actual lifeline.
- **Levers** (in rough order to try): system prompt clarity → comp count N → widening rules → similarity weighting → adding option-premium hints from `option_catalog.desirability_signal` → escalating to Opus 4.7 for hard cars.

## Exit criteria

- T1–T10 complete.
- T11: ≥80% in-the-zone on the 20-item holdout, three consecutive runs at temperature 0.
- All seed and eval artifacts committed (CSVs, holdout JSON, eval run history).

If T11 stalls below ~60% after a week of iteration, that's a signal to
revisit fundamentals — comp coverage, retrieval logic, or whether RAG alone
is sufficient — before pushing into phase 1 (payment / deploy).

## What phase 0 deliberately does NOT include

- x402 wiring, CDP wallet, any HTTP server (phase 1)
- Scrapers, automated comp ingestion (phase 2)
- Sources beyond BaT (phase 2/3)
- Vision on listing photos (deferred)
- VIN decode service (deferred — VIN read from listing page only)
- Any deployment

These belong to later phases. Adding them now blurs the quality-bar bet.
