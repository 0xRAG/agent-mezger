# 03 — Comp Data Ingestion

Goal: keep the `sales` table populated with high-quality 997.1 sold-vehicle
comps. Phase 0 is manual; phase 2 automates.

## Sources, ranked

| Rank | Source                           | Why                                                                                               | ToS note                    |
| ---- | -------------------------------- | ------------------------------------------------------------------------------------------------- | --------------------------- |
| 1    | **Bring a Trailer** sold archive | Highest signal. Full spec, photos, comments, no-reserve flag, sold price. Rich enthusiast detail. | Restricts automated access. |
| 2    | **PCarMarket** sold archive      | Porsche-focused, often higher-end.                                                                | Restricts automated access. |
| 3    | **Cars & Bids**                  | Newer auction site, growing 911 inventory.                                                        | Restricts automated access. |
| 4    | **Cars.com / AutoTrader**        | Asking prices (not sold). Useful for "market floor".                                              | Mixed — varies.             |
| 5    | **Rennlist FS forums**           | Niche, sold prices often disclosed in comments.                                                   | Forum content; cite.        |

## ToS position

**Accept risk.** Mitigations:

- We extract structured _facts_ (price, mileage, options) — we don't
  republish full content.
- Cite source URLs in every appraisal so users land on the original.
- Throttle aggressively: ≤1 req per 5–10s per source, with jitter.
- Rotate user agents; avoid abusive patterns.
- Be ready to swap sources if blocked.
- No paywall circumvention; only public pages.

## Phase 0: manual seeding

Target: ~200 BaT 997.1 sold listings, hand-curated for diversity.

Workflow:

1. Browse BaT 997.1 sold archive.
2. For each listing, capture into a CSV / spreadsheet:
   - source URL
   - sold date
   - sold price
   - year, trim, body, transmission
   - mileage at sale
   - exterior color (+ PTS flag)
   - interior color
   - key options (sport chrono, sport exhaust, aero kit, sport seats,
     PCCB, etc.) — free-text initially, normalized later
   - condition notes (free-text)
3. Import via a one-shot script into `vehicles` + `sales`.

Diversity matrix to aim for:

- All trims represented: Carrera / Carrera S / Carrera 4 / 4S / GT3 / Turbo
- Both bodies: coupe, cabriolet, targa
- Both transmissions: manual, tiptronic
- Mileage spread: <30k, 30–60k, 60–100k, 100k+
- Date spread: prefer last 24 months for recency

## Phase 2: automated scrapers

Architecture (when we get there):

- Per-source parser modules (`scrapers/bat.ts`, `scrapers/pcarmarket.ts`, etc.)
- Shared scheduler running cron (e.g. weekly delta crawl)
- Idempotent insert: dedupe on `source_url`
- Failure-tolerant: per-listing try/catch, continue on parse failure
- Alerting: notify if >X% failure rate (parser drift signal)
- Hosting: not Vercel/CF Workers — needs durable runtime. Railway or
  Fly worker.

Backfill vs ongoing:

- Backfill: walk the sold archive paginated, oldest → newest, once per source.
- Ongoing: weekly delta crawl of recent sold pages.

## Freshness SLO

**30 days.** Comps older than 30 days still usable but weighted down in the
similarity ranker. >180 days: only used as fallback when recent coverage
is thin.

## Open questions

1. **VIN coverage in scraped data**: BaT often shows VIN in photos but not
   structured. OCR? Defer.
2. **Crowd-sourced ingestion**: future feature where appraisal users
   contribute their own sold-vehicle data, paid in a small USDC bounty.
   Interesting later.
3. **Option normalization**: free-text → canonical taxonomy. Build the
   taxonomy as we seed phase 0 — don't over-engineer up front.

### Answers

1. Surely VIN appears as structured data. I'm sure we can get it from the listing page
2. Yeah def could be interesting later on
3. Agreed

## Phase mapping

- **Phase 0**: manual CSV → DB. ~200 records. This is enough to build and
  evaluate the pipeline.
- **Phase 2**: scrapers automated, weekly cron, broader source coverage.
- **Phase 3**: crowd-source, OCR, more sources.
