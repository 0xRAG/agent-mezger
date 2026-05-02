# 911 Appraisal Agent — Project Proposal

## Premise

A public HTTP service designed for **agent-to-agent** consumption. A buyer
prompts their own x402-enabled agent (e.g. *"what is the fair market value
for this 997.1 911"* + BaT link); that agent discovers our service, pays via
x402, and calls us with a **structured request** (a listing URL and/or
pre-extracted vehicle spec, plus an `intent`). We return a reasoned
appraisal — both structured JSON and a prose narrative the calling agent can
relay back to its human — based on comparable sales, current market, and
911-specific factors (paint, options, transmission, mileage, accident
history, etc.).

Service is paid via **x402 (v2 spec)** micropayments. The service custodies
its revenue in an **EVM account** managed by **CDP Server Wallets v2** —
private keys live in a CDP-secured AWS Nitro Enclave TEE, never on our
servers. We use the wallet purely for receipt custody; no programmatic
signing on the request path, so AgentKit (which exists to give LLM agents
on-chain tools) is unnecessary.

## Scope hypothesis (v1)

Concentrate on a **single generation** first to keep comp data tractable and
appraisal quality high. Recommend starting with **997.1 (2005–2008)** since
that's the example given, the cohort is large enough for good comp volume, and
trim/option signals are well-documented. Expand to other generations once the
pipeline works.

Out of scope for v1:

- Non-911 Porsches, non-Porsches
- Buy/sell recommendations (only valuation)
- Binding/legally-warrantied appraisals — disclaimer required

## High-level architecture

```
   client
     │  POST /appraise { prompt, listingUrl }
     ▼
┌────────────────────┐    402 Payment Required + x402 challenge
│   HTTP edge        │◀───────────────────────────────────────┐
│  (Vercel / CF)     │                                        │
│   x402 middleware  │    retry w/ payment proof              │
└─────────┬──────────┘────────────────────────────────────────┘
          │ verified
          ▼
┌────────────────────┐
│  Appraisal agent   │   (LLM tool-use orchestration)
│  ─ fetch listing   │
│  ─ extract spec    │   ── LLM ── (vision for photos?)
│  ─ pull comps      │◀────┐
│  ─ reason on value │     │
│  ─ format response │     │
└─────────┬──────────┘     │
          │                │
          ▼                │
┌────────────────────┐     │
│  Comp DB (Postgres)│─────┘
│  sold listings,    │
│  options, prices   │
└────────▲───────────┘
         │
┌────────┴───────────┐
│  Scrapers (cron)   │  BaT, PCarMarket, Cars.com, etc.
└────────────────────┘

┌────────────────────┐
│  CDP wallet (EOA)  │  receives USDC settled by x402 facilitator
└────────────────────┘
```

## Subsystems (each will get its own artifact)

1. **Payment + wallet stack** — x402 middleware, CDP EOA provisioning, settlement, accounting
2. **Appraisal pipeline** — listing ingestion, spec extraction, comp retrieval, reasoning, output schema
3. **Comp data ingestion** — sources, scrapers, schema, scheduling, ToS strategy
4. **API + hosting** — endpoint shape, rate limits, caching, deployment target
5. **Data model** — Postgres schema for vehicles, sales, options, listings, appraisals

## Open questions to resolve before any code

### Product / scope

- **Generations covered in v1?** Recommend 997.1 only. Confirm or override.
- **Pricing model?** Flat per-request (e.g. $2 USDC)? Tiered by depth (quick estimate vs full report)? Free preview + paid full report?
- **Output shape?** Single number + range + reasoning? Structured JSON (point estimate, confidence interval, comp list, key factors)? Both?
- **Caching policy?** Same listing URL within N hours returns cached result without re-charging? Or always charge but serve cache cheaply?

### Appraisal approach

- **"Train the agent" — assuming you mean RAG over the comp DB, not fine-tuning a model.** Confirm? Fine-tuning is expensive, slow to iterate, and unnecessary if comp retrieval + a strong base model can do the reasoning.
- **Vision on listing photos?** Useful for paint condition, wheel verification, interior wear. Adds latency + cost.
- **VIN decode?** Strongly recommended — Porsche option codes (M-codes) unlock factory-original spec, which dominates value for collector-grade cars. PCG / Porsche.com option lookups are the source of truth.

### Data

- **Sources, ranked.** BaT (sold archive is gold), PCarMarket, Cars & Bids, Cars.com, AutoTrader, Rennlist FS forums. Each has different ToS and structure.
- **Scraping legality.** BaT, PCarMarket, etc. forbid automated access in ToS. Options: (a) accept risk + go slow + rotate, (b) license a data partner, (c) only scrape sources that allow it, (d) crowd-sourced ingestion. Need a position before building scrapers.
- **Backfill vs ongoing.** Initial seed from historical sold archives + ongoing delta crawl?
- **Freshness SLO.** How stale can comps be before appraisal quality degrades? 7 days? 30?

### Infra / ops

- **Vercel vs Cloudflare Workers.** Workers are cheaper at scale and have edge KV; Vercel gives easier Node ecosystem and Postgres connectors. Long-running scraper jobs don't fit either — likely need a separate worker (Railway, Fly, or a Cloudflare durable object queue).
- **Postgres host.** Neon / Supabase / RDS — Neon is cheapest for v1.
- **Secret/key management** for CDP wallet credentials.

### Risk / liability

- **Disclaimer.** Output must include "estimate, not a binding appraisal" language.
- **Abuse.** Even with x402 paywall, infinite-prompt injection or off-topic requests need filtering before they hit expensive LLM calls.

## Phased delivery

| Phase | Goal | Exit criteria |
|-------|------|---------------|
| 0 | Prove appraisal quality | Local CLI: pass it a listing URL, get a reasoned appraisal that a 911 person agrees is "in the zone" 80% of the time. Manually-seeded comp DB (~200 sales). No payment. |
| 1 | Wire payments + deploy | x402 challenge/verify works end-to-end. CDP wallet receives USDC. Public endpoint live. Same comp DB as phase 0. |
| 2 | Automate comp ingestion | Scraper cron pulling new sales weekly. Comp DB grows without manual work. Freshness SLO defined and met. |
| 3 | Expand coverage | Add 996, 991, air-cooled. Possibly add quick-vs-deep tiers. |

## Recommendation on order

Phase 0 first, before any payment or infra work. The whole product hinges on
appraisal quality — if a manually-fed-comps version isn't convincing, no
amount of x402 wiring matters. Once phase 0 lands, x402 + deploy is mostly
glue, and scrapers can run in parallel.

## What I want from you before we proceed

1. Generation scope confirmation (997.1 only?)
2. Pricing model — your gut on flat vs tiered
3. Output shape — JSON-structured or prose?
4. Position on scraping ToS risk
5. Confirm "train" = RAG, not fine-tune
6. Anything missing from the subsystem list above

### Answers

1. 997.1 only to start
2. Can start with flat and add tiered later. Let's start with $1
3. Both
4. Risk accept with your proposed strategy
5. Yes, RAG
6. Think that's it
