# 04 — API + Hosting

## Endpoint surface (v1)

Single endpoint:

```
POST /appraise
Headers:  Content-Type: application/json
          PAYMENT-SIGNATURE: <base64 PaymentPayload>   // on retry after 402 (x402 v2)
Body:     AppraisalRequest — see plans/02-appraisal-pipeline.md
          {
            "listing": { "url": "..." },     // or { "vehicle": {...} }, or both
            "intent": "fair_market",
            "notes": "..."                   // optional
          }

Responses:
  402  Payment Required  (with PAYMENT-REQUIRED header — x402 v2)
  200  OK                (with appraisal JSON + PAYMENT-RESPONSE header)
  400  bad input
  422  unsupported listing source
  429  rate limited
  503  upstream listing fetch failed
```

Optional v1.x:

- `GET /health` — uptime probe
- `GET /supported` — sources we can parse, generations covered

## Caching

- **Key**: `sha256(canonical(request)) + spec_version` — request
  canonicalization normalizes the URL and/or vehicle spec + intent into a
  stable fingerprint, so semantically equivalent requests collide.
- **TTL**: 24h
- **Behavior**: same `payer_address` (from `PaymentPayload.payload.authorization.from`,
  also surfaced as `SettlementResponse.payer`) submitting an equivalent
  request within TTL → free re-fetch. Different payer →
  must pay again, but appraisal computation is skipped (cheap to serve
  cached result).
- **Storage**: Postgres `appraisals` table doubles as the cache. No
  separate Redis in v1.

## Rate limits

- **Pre-payment** (per IP): 10 req/min. Just enough to deter scripted spam
  before LLM costs are involved.
- **Post-payment** (per wallet): 60 req/min.
- 429 with `Retry-After` header.

Implementation: Vercel KV or Cloudflare KV; sliding window.

## Hosting target

**Vercel + Neon Postgres** for v1.

| Concern          | Decision                  | Rationale                                            |
| ---------------- | ------------------------- | ---------------------------------------------------- |
| API runtime      | Vercel Node serverless    | Easiest TS ecosystem; x402 SDK + CDP SDK are Node-first |
| Function timeout | 60s (Pro)                 | Appraisal target ≤30s; 60s headroom                  |
| Postgres         | Neon                      | Cheapest; serverless-friendly pooling                |
| Edge / KV        | Vercel KV for rate limits | Good enough                                          |
| Scrapers (later) | Railway or Fly            | Vercel/CF can't host long jobs cleanly               |

**Fallback if 60s isn't enough**: split into async job pattern —
`POST /appraise` returns 202 + job ID, client polls `GET /appraise/:id`.
More moving parts; only if synchronous timing bites us.

## Observability

Every request logs (structured):

- `request_id`
- `request_fingerprint` (sha256 of canonicalized request)
- `source` (bat, pcarmarket, ..., or `direct_spec` when no URL)
- `payment_tx` (when settled)
- `cache_hit` (bool)
- `comp_count` (how many comps fed to LLM)
- `llm_model`, `input_tokens`, `output_tokens`
- `duration_ms`

Cost-per-request derived from token counts → margin tracking.

Alerts (when we have monitoring):

- 5xx rate spike
- LLM cost-per-request P95 > $0.50
- Source parser failure rate (signals scraper drift)

## Secrets

- `CDP_API_KEY_*` — CDP credentials for wallet provider
- `ANTHROPIC_API_KEY` — LLM
- `DATABASE_URL` — Neon
- `X402_FACILITATOR_URL` — facilitator
- `WALLET_ADDRESS` — public, but config-driven so we can rotate

Vercel env vars (encrypted at rest). No `.env` committed.

## Open questions

1. **Vercel vs Cloudflare Workers**: Workers are cheaper at scale but
   tighter on CPU and ecosystem. Recommend Vercel for v1 simplicity;
   revisit at volume.
2. **Geographic latency**: Base settlement is global; LLM is US-east. Edge
   deployment doesn't help much because LLM call dominates. Single US
   region is fine.
3. **Versioning**: when `spec_version` changes, do we invalidate cache or
   serve stale? Recommend: invalidate.

### Answers

1. Agreed
2. Agreed
3. invalidate

## Phase mapping

- **Phase 0**: skipped — local CLI invocation only.
- **Phase 1**: full implementation. This is the phase where this artifact
  gets built.
- **Phase 2**: scrapers run as separate workers, not on Vercel.
