# VIEWORA — Apify Configuration Verification Report

**Date:** 2026-11-30  
**Vercel Team / Project:** `scorpioconsultingdxb-9036` / `instagram1`  
**Live Canonical URL:** https://instagram1-beta.vercel.app  
**Verification Method:** Authenticated Vercel CLI read-only inspection (`vercel env ls --environment production`) — **zero secrets retrieved, displayed, or written to local files**.

---

## 1. Vercel Production Apify Environment Variable Audit (9/9 Confirmed Present)

| # | Variable Name | Vercel Type | Environment Scope | Expected Owner Config | Status |
|---|---|---|---|---|---|
| 1 | `APIFY_API_TOKEN` | **`Secret` (`Hidden`)** | Production only | Secret configured (server-side only) | **PRESENT (Protected Secret)** |
| 2 | `APIFY_WEBHOOK_SECRET` | **`Secret` (`Hidden`)** | Production only | Secret configured (header-only verification) | **PRESENT (Protected Secret)** |
| 3 | `PROVIDER_APIFY_ENABLED` | `Config` | Production only | `false` | **PRESENT** |
| 4 | `APIFY_DAILY_BUDGET_USD` | `Config` | Production only | `1` | **PRESENT** |
| 5 | `APIFY_MONTHLY_BUDGET_USD` | `Config` | Production only | `4` | **PRESENT** |
| 6 | `APIFY_MAX_COST_PER_RUN_USD` | `Config` | Production only | `0.10` | **PRESENT** |
| 7 | `APIFY_MAX_RESULTS_PER_RUN` | `Config` | Production only | `10` | **PRESENT** |
| 8 | `APIFY_POLL_INTERVAL_MS` | `Config` | Production only | `2000` | **PRESENT** |
| 9 | `APIFY_MAX_RUN_WAIT_MS` | `Config` | Production only | `60000` | **PRESENT** |

> **Honest Scope Disclosure on Config Value Inspection:** Vercel CLI `vercel env ls` displays encrypted digests (`eyJ2IjoidjIiLCJjIj…`) for `Config` variables and `Hidden` for `Secret` variables without decrypting values. Because we strictly avoided `vercel env pull` (to protect `.env.local` and avoid pulling any sensitive values onto disk), all **9 variable names, types (`2` Secret + `7` Config), and `Production`-only scoping** are directly verified via Vercel CLI, while exact numeric/boolean config values (`false`, `1`, `4`, `0.10`, `10`, `2000`, `60000`) will be reflected live in the **Super Admin Apify Control Panel** (`limits` & `CONFIGURED — DISABLED` badge) immediately after the owner authorizes the next controlled Production deployment.

---

## 2. Preservation of Existing Production Security & Database Variables

Verified via `vercel env ls --environment production` (**36 total Production variables**: 9 Apify + 19 Viewora + 8 non-secret Neon metadata):

- **Database Runtime:** `VIEWORA_DATABASE_URL` (`Secret`, Production only — restricted `viewora_app` pooled role) **PRESERVED**.
- **Privileged Neon Credentials:** **0** privileged Neon Marketplace credentials (`DATABASE_URL`, `PGPASSWORD`, `PGUSER`, etc.) and **0** `DATABASE_ADMIN_URL` in Production — **ISOLATION PRESERVED**.
- **Authentication:** `AUTH_SECRET` (`Secret`), `AUTH_URL`, `NEXT_PUBLIC_APP_URL` — **PRESERVED**.
- **Safety Locks & External Providers:** `DEMO_MODE_ENABLED`, `NEXT_PUBLIC_DEMO_MODE`, `VIEWORA_ENABLE_DEMO_PROVIDER`, `PAYMENTS_ENABLED`, `NEXT_PUBLIC_PAYMENTS_ENABLED`, `PUBLIC_REGISTRATION_ENABLED`, `BETA_PUBLIC_REGISTRATION_ENABLED`, `BACKGROUND_JOBS_ENABLED`, `EMAIL_NOTIFICATIONS_ENABLED`, and all 6 other `PROVIDER_*_ENABLED` flags — **ALL PRESERVED**.
- **Browser Exposure Check:** Zero `NEXT_PUBLIC_APIFY_*` variables exist anywhere in Vercel or the codebase.

---

## 3. Mandatory Owner Security Confirmation — Previously Exposed Token Revocation

> **[REQUIRED OWNER CONFIRMATION BEFORE DEPLOYMENT OR CONNECTION TEST]**  
> Please explicitly confirm that any previously exposed Apify API token has been **permanently revoked in Apify Console** (Settings → API & Integrations → Personal API Tokens) and replaced with a brand-new token now stored exclusively as the `APIFY_API_TOKEN` Secret in Vercel Production.

---

## 4. Cost Protection & Webhook Security Verification (Tasks 3 & 4)

### 4.1 Multi-Layer Cost Protection Alignment
| Layer | Configured Limit | Enforcement Mechanism | Verified Behavior |
|---|---|---|---|
| **Apify Platform Limit** | `\$5.00 / mo` (`\$0.27` used, `\$4.73` remaining) | Apify account-level `maxMonthlyUsageUsd` | Hard account ceiling on Apify platform |
| **Viewora Monthly Cap** | `APIFY_MONTHLY_BUDGET_USD=4` | `executeApprovedApifyActorRun()` pre-flight gate + `reserveDistributedApiBudget()` | Blocks (`HTTP 429`) before reaching `$5` Apify cap |
| **Viewora Daily Cap** | `APIFY_DAILY_BUDGET_USD=1` | `executeApprovedApifyActorRun()` pre-flight gate | Prevents single-day exhaustion |
| **Max Cost Per Run** | `APIFY_MAX_COST_PER_RUN_USD=0.10` | Clamped by `clampActorRunCaps()` + sent natively as `?maxTotalChargeUsd=0.1` | Enforced natively by Apify SDK `ChargingManager` on Pay-Per-Result / Pay-Per-Event Actors *(caveat: verify Actor `minimalMaxTotalChargeUsd <= 0.10` during pilot pre-check)* |
| **Max Results Per Run** | `APIFY_MAX_RESULTS_PER_RUN=10` | Clamped by `clampActorRunCaps()` + sent natively as `?maxItems=10` | Hard cap on dataset extraction volume |
| **Duplicate Request Prevention** | In-flight coalescing + SHA-256 `Idempotency-Key` + 30-min TTL cache | `ExternalApiGateway` + `apify.ts` | Prevents concurrent duplicate charges |
| **Cost Settlement & Invoice Disclosure** | `reconcileApiSpendReservation()` settles `data.usageTotalUsd` (refunds failed runs) | Fixed-precision micro-USD (`toMicroUsd`) | Super Admin panel explicitly separates **Estimated USD** from **Confirmed `usageTotalUsd`** and never treats estimates as confirmed invoices |
| **Emergency Shutdown** | Durable PostgreSQL kill switch (`apify_public_instagram`) + `PROVIDER_APIFY_ENABLED=false` | Super Admin Integration Center | Zero-deploy immediate halt |

### 4.2 Official Apify Webhook Authentication Audit (Task 4)
- **Official Apify Documentation Reality Check:** Apify webhooks do **NOT** natively generate cryptographic HMAC signatures (unlike Stripe or Resend/Svix). Official Apify documentation supports passing a shared secret via custom **`headersTemplate`** (`{"Authorization": "Bearer <APIFY_WEBHOOK_SECRET>"}`) or via URL query string (plus static outbound IP allowlisting).
- **Viewora Hardened Receiver Implemented ([src/app/api/webhooks/apify/route.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/app/api/webhooks/apify/route.ts)) — NOT Registered Live Yet:**
  - Enforces **header-only** secret authentication (`Authorization: Bearer` or `x-apify-webhook-secret`) using `crypto.timingSafeEqual()`.
  - **Explicitly rejects secrets in URL query strings (`?secret=...` / `?token=...`)** even if a valid header is also present (`HTTP 401`).
  - Enforces a hard **256 KB** payload limit (`HTTP 413`).
  - Validates JSON body against strict Zod `apifyWebhookPayloadSchema` (`HTTP 400`).
  - Rejects stale `createdAt` timestamps outside a **5-minute (`300s`) replay window** (`HTTP 401`).
  - Deduplicates Apify exponential-backoff retries via PostgreSQL `public.webhook_events` unique `(provider='apify', event_id)` index (`{ ok: true, deduplicated: true }`).
- **Live Webhook Status:** **NOT registered on Apify** (per Task 4 restriction).
