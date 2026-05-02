# 02 — Appraisal Pipeline

The product. Phase 0 hinges on this. Everything else is glue.

## Inputs

Structured `AppraisalRequest` from a calling agent:

```json
{
  "listing": {
    "url": "https://bringatrailer.com/listing/...", // one-of with vehicle
    "vehicle": {
      // one-of with url
      "vin": "WP0AB29...",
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
  "intent": "fair_market", // enum; v1 only supports fair_market
  "notes": "..." // optional free-form, never load-bearing
}
```

Validation: at least one of `listing.url` or `listing.vehicle` is required.
If both are present, fetch the URL but `vehicle` fields win on conflict.

## Stages

### 1. Listing ingestion (skipped when only `vehicle` provided)

Run only when `listing.url` is present. If `listing.vehicle` is also
present, ingest the URL but let `vehicle` fields override on conflict. If
only `vehicle` is provided, skip this stage entirely and proceed with the
caller-supplied spec.

Per-source parser tries first; LLM extraction is fallback.

| Source                | Strategy                                                           |
| --------------------- | ------------------------------------------------------------------ |
| BaT                   | Structured-ish HTML — custom parser for title/spec/photos/comments |
| PCarMarket            | Custom parser                                                      |
| Cars & Bids           | Custom parser                                                      |
| Cars.com / AutoTrader | Custom parser                                                      |
| Anything else         | LLM-fallback: pass cleaned HTML, ask for spec JSON                 |

Output of this stage: a normalized **ListingSpec**:
`{ year, trim, body, transmission, mileage, exterior_color, interior_color,
   vin?, options[], condition_notes, photos[], source, source_url }`

### 2. VIN decode (best-effort)

If VIN present, look up Porsche option codes (M-codes) → unlock factory-original
spec. Merges into `options[]`. Skip silently if no VIN.

### 3. Comp retrieval

Query the comp DB (`sales` joined to `vehicles`) with a similarity score:

- Hard filters: same `generation` (997.1), same `body`, transmission match
  (manual ≠ tiptronic, large value impact)
- Soft factors (weighted): mileage proximity, sold-date recency, trim match,
  color/options overlap

Return top **N=12** comps by similarity. If <5 match strict filters,
progressively widen (date range first, then trim, then body).

### 4. Reasoning

LLM call with system prompt + resolved spec + retrieved comps + request
`intent` + optional `notes`. The LLM produces structured output (see schema
below). Comp citations must reference items in the retrieved set — no
hallucinated comps.

Recommendation: **Claude Sonnet 4.6** as default; **Opus 4.7** as a tier-2
override for harder cars (GT/RS variants, no comps, ambiguous spec).

### 5. Output formatting

Single response, both prose and structured:

```json
{
  "estimate": {
    "point": 78500,
    "low": 72000,
    "high": 85000,
    "currency": "USD"
  },
  "confidence": "medium", // low | medium | high
  "factors": {
    "positive": ["manual transmission", "PTS exterior", "documented service"],
    "negative": ["no PCCB", "non-original wheels", "thin recent comps"]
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
  "prose": "Markdown-formatted narrative explanation...",
  "disclaimer": "Estimate only, not a binding appraisal. ..."
}
```

## Agent tools (LLM function calling)

Plain tool-use against the LLM SDK — no AgentKit. Tool definitions the
agent can invoke:

- `fetch_listing(url)` → ListingSpec
- `decode_vin(vin)` → option codes, factory spec
- `query_comps(filters, limit)` → ranked comps
- `lookup_option(code_or_key)` → human name + canonical category

## Quality bar

**80% "in the zone"** on a 20-listing holdout set, judged by a human who
knows 997.1 market.

- Holdout: 20 BaT 997.1 sold listings, hand-picked for spread (Carrera /
  Carrera S / 4S / GT3, manual + tip, range of mileage and condition).
- Eval: pass each listing's URL through the pipeline; compare estimate band
  vs actual sold price. "In the zone" = sold price within `[low, high]`.
- Run weekly during phase 0 development.

## Open questions

1. **N comps**: 12 is a guess. Could be 8 or 20. Empirical.
2. **Pre-rank vs LLM-judge for weighting**: start with similarity-based
   pre-rank, let LLM weight within the retrieved set.
3. **Vision on photos**: deferred. Adds latency + cost. Revisit when we have
   a baseline to measure improvement against.
4. **Thin-coverage fallback**: when <3 comps survive even after widening,
   surface "low confidence" loud and clear in the response.
5. **Prompt injection via `notes`**: the optional `notes` field is the only
   free-form caller input and must never be load-bearing for the estimate.
   Template it into the user message as untrusted context, never the system
   message.

### Answers

1. 12 is fine
2. agreed
3. agreed
4. agreed
5. yes, important to guard against prompt injection

## Phase mapping

- **Phase 0**: full build of stages 1, 3, 4, 5. VIN decode optional. Manual
  comp DB. CLI invocation.
- **Phase 1**: same code, deployed behind x402 + HTTP.
- **Phase 2**: scrapers feed comp DB; quality bar should rise as comps grow.
