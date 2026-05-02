# 05 — Data Model (Postgres)

Sketch only — exact column types/constraints get refined when we write the
migration. Schema below is the conceptual shape.

## Tables

### `vehicles`

A specific car (where known). Same VIN can sell multiple times — that's
multiple `sales` rows pointing to one `vehicles` row.

```
id                  uuid pk
vin                 text  null  -- unique when not null
generation          text        -- '997.1'
model_year          int
trim                text        -- 'Carrera S', 'Carrera 4S', 'GT3', 'Turbo'
body                text        -- 'coupe' | 'cabriolet' | 'targa'
transmission        text        -- 'manual' | 'tiptronic'
exterior_color      text
exterior_pts        bool        -- paint to sample
interior_color      text
options             jsonb       -- canonical option keys + free-text overflow
created_at          timestamptz
updated_at          timestamptz
```

Indexes: `(generation, model_year, trim, transmission)`,
unique partial on `vin where vin is not null`.

### `sales`

A specific transaction.

```
id                  uuid pk
vehicle_id          uuid fk vehicles
source              text        -- 'bat' | 'pcarmarket' | 'cnb' | 'cars_com' | 'manual'
source_listing_id   text        -- source's own ID if known
source_url          text unique
sold_at             date
price_usd           numeric
currency            text default 'USD'
reserve_met         bool null
bid_count           int  null
mileage_at_sale     int  null   -- duplicated here because vehicles.options
                                --   doesn't carry mileage; mileage is per-sale
condition_notes     text null
raw                 jsonb       -- original parsed payload, for re-extraction
created_at          timestamptz
updated_at          timestamptz
```

Indexes: `(sold_at desc)`, `(source, source_listing_id)`.

### `option_catalog`

Canonical reference for options. Built up as we encounter new ones.

```
key                 text pk     -- canonical key, e.g. 'sport_chrono' or M-code 'M220'
name                text        -- human-readable
description         text
category            text        -- 'performance' | 'aesthetic' | 'comfort' | 'mechanical'
desirability_signal numeric null -- learned premium estimate, populated later
```

Used by `lookup_option` agent tool.

### `appraisals`

Every appraisal we produce. Doubles as the cache.

```
id                      uuid pk
request                 jsonb      -- full AppraisalRequest as received
request_fingerprint     text       -- sha256 of canonicalized request, indexed
intent                  text       -- denormalized from request for filtering
payer_address           text null
payment_id              uuid fk payments null
result                  jsonb      -- full structured response
comps_used              uuid[]     -- fk array to sales.id
llm_model               text
llm_input_tokens        int
llm_output_tokens       int
duration_ms             int
spec_version            text       -- bump invalidates cache
created_at              timestamptz
```

Indexes: `(request_fingerprint, created_at desc)`,
`(payer_address, request_fingerprint, created_at desc)`.

### `payments`

Settled x402 payments.

```
id                  uuid pk
tx_hash             text unique
payer_address       text
amount_usdc         numeric
network             text        -- CAIP-2: 'eip155:8453' (Base) | 'eip155:84532' (Base Sepolia)
appraisal_id        uuid fk appraisals null  -- linked once appraisal completes
received_at         timestamptz
```

Indexes: `(payer_address, received_at desc)`.

## Design notes

- **`vehicles` separate from `sales`** because the same car (VIN) can sell
  multiple times. Sale history is a real signal — flips, ownership churn.
- **`raw` jsonb on `sales`** so we can re-extract structured fields if our
  parser improves, without re-scraping. Cheap insurance.
- **Options as jsonb** initially, `option_catalog` normalizes lookups.
  Don't build a full join table for options in v1 — premature.
- **`appraisals` is the cache**. No Redis. Postgres is fast enough for
  this access pattern at v1 volume.
- **`spec_version` on appraisals** lets us invalidate cache on pipeline
  changes without migrating data.
- **No user/account table** — x402 makes the wallet address the identity.
  If we add accounts later, link via `payer_address`.

## Open questions

1. **VIN history aggregation**: when same VIN sells twice, do we expose
   that to the appraiser? Probably yes — flip detection is signal.
2. **Soft delete vs hard delete** for revoked / mispriced sales: soft
   delete (column flag) keeps history.
3. **Price normalization for non-USD sales**: don't bother in v1
   (US-only market focus).

### Answers

1. Probably yes
2. Soft delete
3. Don't bother

## Phase mapping

- **Phase 0**: `vehicles`, `sales`, `option_catalog`, `appraisals`. No
  `payments`.
- **Phase 1**: add `payments`; link `appraisals.payment_id`.
- **Phase 2**: no schema changes expected; scrapers populate existing
  tables.
