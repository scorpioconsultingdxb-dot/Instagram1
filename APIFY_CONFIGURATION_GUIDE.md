# VIEWORA — Apify Configuration & Operations Guide

**Date:** 2026-11-30  
**Current State:** **DISABLED BY DEFAULT (`PROVIDER_APIFY_ENABLED=false`)** — Do NOT set `PROVIDER_APIFY_ENABLED=true` until legal sign-off and owner approval are completed.

---

## 1. Environment Variable Contract (Verified Against `src/lib/env.ts`)

All Apify configuration variables are strictly **server-side only** (zero `NEXT_PUBLIC_*` secret variables):

| Variable | Type / Default | Required to Activate | Purpose |
|---|---|---|---|
| `APIFY_API_TOKEN` | Secret string (`""`) | **Yes** | Server-side Apify Personal API Token (`apify_api_...`), sent exclusively via `Authorization: Bearer` header. Never placed in URLs or client bundles. |
| `PROVIDER_APIFY_ENABLED` | `'true'` \| `'false'` (`'false'`) | **Yes** | Master activation flag. Even when `APIFY_API_TOKEN` is set, Apify remains inactive unless this equals `'true'`. |
| `APIFY_DAILY_BUDGET_USD` | Number (`5`) | Recommended | Hard daily spending cap in USD enforced before launching any Actor run. |
| `APIFY_MONTHLY_BUDGET_USD` | Number (`100`) | Recommended | Hard monthly spending cap in USD enforced before launching any Actor run. |
| `APIFY_MAX_COST_PER_RUN_USD` | Number (`0.50`, max `25`) | Recommended | Hard per-run cap clamped per Actor (`<= $0.25–$0.30`) and forwarded natively to Apify as `maxTotalChargeUsd`. |
| `APIFY_MAX_RESULTS_PER_RUN` | Integer (`50`, range `1–200`) | Recommended | Hard per-run item cap clamped per Actor and forwarded natively to Apify as `maxItems`. |
| `APIFY_WEBHOOK_SECRET` | Secret string (`""`, min 16 chars) | Optional | Timing-safe shared secret verified exclusively via `Authorization: Bearer` or `x-apify-webhook-secret` header (never query string). |
| `APIFY_POLL_INTERVAL_MS` | Integer (`1500`, range `100–10000`) | Optional | Interval between `GET /v2/actor-runs/{runId}` polls. |
| `APIFY_MAX_RUN_WAIT_MS` | Integer (`25000`, range `1000–120000`) | Optional | Maximum wait window per synchronous web request before timing out cleanly. |

---

## 2. Secure Apify Account & Token Provisioning (When Owner Approves)

1. **Single Corporate Apify Account:** Create one Viewora-owned Apify account with hardware/TOTP 2FA enabled.
2. **Hard Platform Usage Limit (Defense in Depth):**
   - In Apify Console → Settings → Billing → **Usage Limit**, set a hard monthly USD ceiling matching `APIFY_MONTHLY_BUDGET_USD` (e.g., `\$25` for initial pilot) so Apify itself halts runs if the cap is reached.
3. **Generate Dedicated Server Token:**
   - In Apify Console → Settings → API & Integrations → Personal API Tokens, create a named token (`viewora-production-server`).
   - Store the token in your password manager; **never paste into chat, source code, git commits, or URLs**.
4. **Configure Vercel Production Secrets (Via Stdin / Dashboard — Sensitive Marked `Secret`):**
   - Add `APIFY_API_TOKEN` (Production, **Secret**)
   - Add `APIFY_WEBHOOK_SECRET` (Production, **Secret**, 48+ random hex chars via `openssl rand -hex 24`)
   - Add `APIFY_DAILY_BUDGET_USD=5`, `APIFY_MONTHLY_BUDGET_USD=25`, `APIFY_MAX_COST_PER_RUN_USD=0.25`, `APIFY_MAX_RESULTS_PER_RUN=20`
   - Keep `PROVIDER_APIFY_ENABLED=false` until all 10 Super Admin activation checklist gates and legal sign-off pass.

---

## 3. Server-Side Transport, SSRF & Webhook Security Rules

- **Strict Bearer Header:** Every Apify REST API v2 request in [src/lib/providers/apify.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/providers/apify.ts) sends `Authorization: Bearer <APIFY_API_TOKEN>`. Passing `?token=` in query strings is prohibited to prevent token leaks in proxy/access logs.
- **SSRF Allowlist:** [src/lib/integrations/ssrf.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/integrations/ssrf.ts) strictly restricts `apify_public_instagram` outbound HTTPS traffic to `api.apify.com` on port `443`, blocking private IPs, localhost, IMDS, and redirects to unapproved hosts.
- **Response Size Ceiling:** `readBoundedResponseJson()` enforces a hard `1 MB` payload ceiling per upstream response.
- **Secret Redaction:** `redactSecretsAndPii()` automatically scrubs `apify_api_*` tokens, Bearer headers, query tokens, and email addresses before logging or surfacing errors.
- **Webhook Authentication:** `verifyApifyWebhookRequest()` requires `Authorization: Bearer <APIFY_WEBHOOK_SECRET>` or `x-apify-webhook-secret` header using `crypto.timingSafeEqual()`, and **rejects** any request carrying `secret`, `token`, or `webhookSecret` in the URL query string.

---

## 4. Super Admin Integration Center Controls

Navigate to `/en/admin` → **Integration Center** tab to inspect and control Apify without touching server env files:
- **Apify Control Panel:** Shows live readiness state (`disabled by flag`, `unconfigured`, `enabled ready`, `kill switched`), masked token status (`apify_api_***…***`), webhook secret status, API requests, Actor runs, results received, failed runs, estimated vs. confirmed `usageTotalUsd` cost, daily/monthly limits, cache hit rate, and the 5-row Approved Actors table.
- **10-Point Governance Checklist:** Select `apify_public_instagram` in the Provider Activation Readiness Checklist dropdown to record all 10 approvals in PostgreSQL.
- **Emergency Disable Runbook (2-Layer Kill Switch):**
  1. **Immediate (0 seconds, no redeploy):** Click **Emergency Disable Apify** in the Super Admin Integration Center (writes durable halt record to PostgreSQL and immediately halts new runs across instances).
  2. **Permanent / Config-Level:** Set `PROVIDER_APIFY_ENABLED=false` in Vercel Production and redeploy, and/or revoke the token in Apify Console.

---

## 5. Local Mocked Verification (Zero Paid Credits)

Run the mocked contract & integration test suite locally without an Apify account or network access:

```bash
npx vitest run src/lib/providers/apify.test.ts
```
