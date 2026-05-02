# 01 — Payment + Wallet Stack

## Responsibility

Take money for `/appraise` requests via **x402**, settle in **USDC on Base**,
custody proceeds in an **EVM account** managed by **CDP Server Wallets v2**.
The wallet is passive — it only receives funds. No on-chain agent actions, so
AgentKit is not used.

## Confirmed decisions

- **Spec version**: **x402 v2** — payment data lives in HTTP headers
  (`PAYMENT-REQUIRED`, `PAYMENT-SIGNATURE`, `PAYMENT-RESPONSE`); CAIP-2
  network identifiers; `x402Version: 2` in payloads. v2 SDKs are
  backward-compatible with v1, but we target v2 from day one.
- **Network**: Base mainnet → CAIP-2 `eip155:8453`. Dev/testnet: Base
  Sepolia → `eip155:84532`.
- **Asset**: USDC (referenced by ERC-20 contract address on the chosen chain;
  contract address lives in env config so we can flip mainnet/testnet).
- **Price**: $1 USDC flat per request. Tiers deferred.
- **Wallet**: CDP Server Wallets v2 EVM account, accessed via the CDP SDK
  (`@coinbase/cdp-sdk`). Private keys are held inside an AWS Nitro Enclave
  TEE managed by CDP; we never see them. Auth: a single **Wallet Secret**
  env var.
- **Why not AgentKit**: AgentKit's value is wrapping a wallet so an LLM
  agent can transact on-chain. Our agent never transacts — the wallet only
  receives x402-settled USDC. Direct CDP SDK usage avoids the dependency
  with no loss of capability.
- **Facilitator**: start with x402's hosted facilitator. Self-host only if
  volume justifies it.

## Flow

```
1. Client → POST /appraise (no payment)
2. Server → 402 Payment Required
   Header: PAYMENT-REQUIRED (base64-encoded PaymentRequired):
   {
     "x402Version": 2,
     "error": "payment required",
     "resource": { "url": "/appraise", "description": "...",
                   "mimeType": "application/json" },
     "accepts": [{
       "scheme":  "exact",
       "network": "eip155:8453",          // CAIP-2 — Base mainnet
       "asset":   "<USDC contract on Base>",
       "amount":  "1000000",              // 1 USDC, 6 decimals
       "payTo":   "<CDP EOA address>",
       "maxTimeoutSeconds": 60
     }]
   }
3. Client signs a PaymentPayload (containing { signature, authorization })
   and retries with header PAYMENT-SIGNATURE (base64-encoded PaymentPayload).
4. Server middleware verifies with facilitator → settles → forwards to handler.
5. Handler runs appraisal → response includes header PAYMENT-RESPONSE
   (base64-encoded SettlementResponse: { success, transaction, network, payer }).
```

## Accounting

Every settled payment writes a row to `payments` (see `05-data-model.md`):
`tx_hash`, `payer_address`, `amount`, `appraisal_id`, `received_at`.

The same `payer_address` requesting the **same listing URL within 24h** gets
a free re-fetch (cache hit, no new 402). Pricing is per
"I-want-to-know-the-value", not per HTTP call.

## Risk / liability

- **Idempotency / refunds**: none in v1. Caching covers retries; if appraisal
  fails after payment, we still return the cached/best-effort result.
  Refund logic adds complexity disproportionate to $1 transactions.
- **Replay**: covered by the `Authorization` struct's `nonce`, `validAfter`,
  and `validBefore` fields verified by the facilitator. Document trust in
  facilitator.
- **Key compromise**: CDP custodies; rotation flow lives at CDP, not in app.

## Open questions

1. **Single wallet vs operations/treasury split?** Recommend single for v1;
   add a treasury sweep job later if volume warrants.
2. **Withdrawal**: manual via CDP UI initially. Programmatic later.
3. **Agent self-funding** (the wallet pays for its own LLM costs out of
   earnings) — cool, deferred.

## Phase mapping

- **Phase 0**: skipped entirely. Local CLI, no payment.
- **Phase 1**: full middleware + CDP wallet. This is the phase where this
  artifact gets implemented.
- **Phase 2+**: optional treasury split, programmatic withdrawal.
