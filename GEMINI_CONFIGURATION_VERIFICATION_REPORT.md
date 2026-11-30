# VIEWORA — GEMINI CONFIGURATION VERIFICATION REPORT

**Date:** 30 November 2026  
**Vercel Project:** `scorpioconsultingdxb-9036/instagram1` (`https://instagram1-beta.vercel.app`)  
**Gemini Runtime Status:** **DISABLED** (`PROVIDER_GEMINI_ENABLED=false`)  
**Google AI Studio Tier:** **Free Tier** (no billing account linked, `$0.00` spent, `0` AI generations executed)  
**Deployment Status:** **NOT DEPLOYED** (awaiting separate owner deployment authorization per policy)

---

## 1. Vercel Production Environment Variable Audit (Task 1)

Verified via authenticated `vercel env ls production` on **30 November 2026** without retrieving or exposing any secret values:

| Environment Variable | Present in Vercel Production? | Observed Type | Scope | Notes |
| :--- | :---: | :---: | :---: | :--- |
| `GEMINI_API_KEY` | **YES** | `Secret` (`Hidden`) | `Production` | Created ~10 minutes prior to audit; value never displayed |
| `PROVIDER_GEMINI_ENABLED` | **YES** | `Secret` (`Hidden`) | `Production` | Owner confirmed updated to `false`; Gemini stays strictly disabled |
| `AI_DAILY_BUDGET_USD` | **YES** | `Config` | `Production` | Observed already created in Production (~20s prior to audit) |
| `GEMINI_MODEL` | **NO (Missing)** | — | — | Required Config variable; recommended value: `gemini-3.5-flash-lite` |
| `AI_MONTHLY_BUDGET_USD` | **NO (Missing)** | — | — | Required Config variable; recommended value: `5` (`$5.00`) |

All other external providers (`PROVIDER_APIFY_ENABLED`, `PROVIDER_META_ENABLED`, `PROVIDER_AUTHORIZED_INSIGHTS_ENABLED`, `PROVIDER_LICENSED_THIRD_PARTY_ENABLED`, `PROVIDER_PUBLIC_DATASET_ENABLED`, `PROVIDER_RESEND_ENABLED`), `PAYMENTS_ENABLED`, `VIEWORA_ENABLE_DEMO_PROVIDER`, and `PUBLIC_REGISTRATION_ENABLED` remain untouched and disabled. `DATABASE_ADMIN_URL` remains absent from Production runtime.

---

## 2. Exact Supported Model Variable & Low-Cost Model Recommendation (Tasks 2 & 3)

- **Exact Codebase Environment Variable:** `GEMINI_MODEL` (defined in [env.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/env.ts#L31) and [catalog.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/integrations/catalog.ts#L194); legacy fallback alias `AI_PROVIDER_MODEL` is also parsed, but `GEMINI_MODEL` is canonical).
- **Important Legacy Finding:** Viewora's previous default (`gemini-2.5-flash`) is now **legacy / deprecated** for new selections in Google AI Studio. The codebase fallback in [env.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/env.ts) and [studio.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/ai/studio.ts) has been updated to `gemini-3.5-flash-lite`.
- **Recommended Currently Supported Low-Cost Model (Free-Tier Available):**
  - **Primary Recommendation:** **`gemini-3.5-flash-lite`**
    - **Free Tier Availability:** Available on Google AI Studio Free tier (`$0` input & output tokens within per-project RPM/RPD quotas; no billing account required).
    - **Capabilities:** 1M token context window, fast latency, native `responseMimeType: "application/json"` structured output, ideal for Viewora's compact analytical summaries (`<= 8,000` input chars, `700–1,200` output tokens).
    - **Future Paid Standard Rate (if upgraded later):** `$0.30 / 1M` input tokens, `$2.50 / 1M` output tokens (~`$0.001–$0.004` per Viewora report).
  - **Lowest-Cost Alternative (Free-Tier Available):** `gemini-3.1-flash-lite` (Free tier available; Paid Standard `$0.25 / 1M` input, `$1.50 / 1M` output).
  - **Balanced Higher-Reasoning Option (for future paid upgrade):** `gemini-3.8-flash`.

---

## 3. Exact AI Budget Environment Variables & Recommended Initial Caps (Tasks 4 & 5)

- **Exact Codebase Environment Variables** ([env.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/env.ts#L32-L33)):
  - **Daily AI Budget:** `AI_DAILY_BUDGET_USD` (codebase default: `10`)
  - **Monthly AI Budget:** `AI_MONTHLY_BUDGET_USD` (codebase default: `150`)
- **Recommended Initial Caps (Subject to Owner Approval):**
  - `AI_DAILY_BUDGET_USD=0.50` (**`$0.50 / day`**)
  - `AI_MONTHLY_BUDGET_USD=5` (**`$5.00 / month`**)
- **Strict Lowest-Applicable Precedence:**
  - Effective daily limit = `min(API_DAILY_COST_CAP_USD [$15], AI_DAILY_BUDGET_USD [$0.50], cost_budgets['provider:gemini_ai'])` = **`$0.50 / day`**.
  - Effective monthly limit = `min(API_MONTHLY_COST_CAP_USD [$200], AI_MONTHLY_BUDGET_USD [$5.00], cost_budgets['provider:gemini_ai'])` = **`$5.00 / month`**.

---

## 4. Remaining Required Environment Variables Table (Task 9)

Add or confirm the following in **Vercel Production (`Settings → Environment Variables`)** before deploying and running the `$0` read-only model metadata check:

| Environment Variable | Recommended Value | Type | Scope | Status in Vercel Prod | Purpose |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `GEMINI_API_KEY` | *(Existing Google AI Studio key)* | **Secret** | Production | **Configured** | Server-only authentication sent exclusively via `x-goog-api-key` header |
| `PROVIDER_GEMINI_ENABLED` | `false` | Config / Secret | Production | **Configured (`false`)** | Master activation switch; MUST remain `false` during verification & free-tier evaluation |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` | **Config** | Production | **Add Now** | Selects currently supported, low-cost, free-tier-available Gemini model |
| `AI_DAILY_BUDGET_USD` | `0.50` | **Config** | Production | **Verify Value = `0.50`** | Hard `$0.50/day` AI spend ceiling enforced atomically in PostgreSQL |
| `AI_MONTHLY_BUDGET_USD` | `5` | **Config** | Production | **Add Now** | Hard `$5.00/month` AI spend ceiling enforced atomically in PostgreSQL |

---

## 5. Membership AI Quotas & Distributed PostgreSQL Spending Protection (Task 6)

### 5.1 Atomic Membership Monthly Quotas (Verified in [catalog.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/entitlements/catalog.ts) & [studio.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/ai/studio.ts))
Enforced atomically per user in PostgreSQL via `reserveAtomicAiMonthlyQuota()` using `pg_advisory_xact_lock('viewora:ai_quota:{userId}')` under Row-Level Security (`withUserRlsContext`) counting `max(ai_usage_records, ai_reports)` for the current UTC month:

| Plan Tier | Enabled | Monthly AI Quota | Enforcement Behavior |
| :--- | :---: | :---: | :--- |
| **Free** | No | `0` | Immediately blocked (`HTTP 403 AI_NOT_INCLUDED`) |
| **Starter** | Yes | `3 / month` | Hard cap (`HTTP 403 AI_QUOTA_EXCEEDED` on 4th request) |
| **Premium** | Yes | `15 / month` | Hard cap (`HTTP 403 AI_QUOTA_EXCEEDED` on 16th request) |
| **Pro** | Yes | `50 / month` | Hard cap (`HTTP 403 AI_QUOTA_EXCEEDED` on 51st request) |
| **Agency** | Yes | `150 / month` | Hard cap (`HTTP 403 AI_QUOTA_EXCEEDED` on 151st request) |

### 5.2 Distributed PostgreSQL Spending Protection Hardening Completed
During this audit, two pre-activation security upgrades were completed in [gemini.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/ai/gemini.ts) and [studio.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/ai/studio.ts):
1. **Header-Only Key Transport:** Eliminated legacy `?key=...` URL query-string authentication; all outbound calls now use strictly `x-goog-api-key` HTTP headers with SSRF allowlist validation (`generativelanguage.googleapis.com` only via `validateOutboundProviderUrl('gemini_ai', ...)`).
2. **Gateway & Atomic PostgreSQL Spend Protection:** `generateAiProfileReport()` now routes through `defaultApiGateway.execute({ providerId: 'gemini_ai', ... })`, inheriting `pg_advisory_xact_lock` atomic daily/monthly reservations (`$0.50/day`, `$5/month`), idempotent settlement/refund, expired reservation recovery, fail-closed `HTTP 503` on DB outage, and persistent global/provider emergency kill switches across all Vercel serverless instances. `studio.ts` also changed distributed budget errors from fail-open to fail-closed (`budget_store_unavailable_fail_closed`).

---

## 6. Super Admin Read-Only Verification & PostgreSQL Persistence (Tasks 7 & 8)

Built directly mirroring the verified Apify architecture — **zero schema migrations required** (uses existing `public.system_settings` accessible to `viewora_app`):

| Component | File | Details |
| :--- | :--- | :--- |
| **PostgreSQL Persistence Repo** | [gemini.repo.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/db/repositories/gemini.repo.ts) | Persists sanitized `PersistedGeminiConnectionRecord` under `gemini_connection_verification_v1` in `public.system_settings`; redacts all keys/PII via `redactSecretsAndPii()`; survives cold starts and page reloads |
| **Read-Only `$0` Verifier** | [gemini.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/ai/gemini.ts) (`verifyGeminiReadOnlyConnection`) | Calls strictly `GET https://generativelanguage.googleapis.com/v1beta/models/{GEMINI_MODEL}` with `x-goog-api-key` header; **NEVER** calls `:generateContent`; validates response with Zod (`geminiModelMetaSchema`); works while `PROVIDER_GEMINI_ENABLED=false`; records `contentGenerationsStarted: 0`, latency, counts, token limits, and timestamps |
| **Super Admin Action Endpoint** | [actions/route.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/app/api/admin/actions/route.ts) | `type: "verify_gemini_connection"` protected by CSRF + `requireAdminApi()` + `manage_flags` RBAC; writes immutable `admin.gemini_connection.verified_readonly` event to `audit_logs` |
| **Super Admin Control Panel** | [AdminConsole.tsx](file:///c:/Users/Scorpio/Videos/Instagram/src/components/admin/AdminConsole.tsx) | Displays `CONFIGURED — DISABLED`, `CONNECTION: VERIFIED/UNVERIFIED/FAILED`, `STORAGE: PostgreSQL`, masked key (`AIza***`), model token limits, effective daily/monthly caps, read-only vs. generation counters, `Verify Read-Only Model Metadata ($0)` button, `Open Google AI Studio ↗` link, `Gemini Checklist (0/10)` jump, and prominent Free-Tier Privacy Restriction banner |
| **Admin Telemetry Routes** | [integrations/route.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/app/api/admin/integrations/route.ts), [overview/route.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/app/api/admin/overview/route.ts), [admin/page.tsx](file:///c:/Users/Scorpio/Videos/Instagram/src/app/%5Blocale%5D/admin/page.tsx), [admin/[section]/page.tsx](file:///c:/Users/Scorpio/Videos/Instagram/src/app/%5Blocale%5D/admin/%5Bsection%5D/page.tsx) | All hydrate `geminiManagement` via `loadGeminiAdminSnapshot()` |

---

## 7. Free-Tier Data Privacy & Processing Restrictions Review (Task 10)

Under **Google's Gemini API Additional Terms of Service — Unpaid Services (Free Tier)**:

| Policy Area | Free Tier (Current State) | Paid Tier (Billing Linked — Future) | Viewora Compliance Requirement |
| :--- | :--- | :--- | :--- |
| **Training & Human Review** | **Google MAY log, review (including human reviewers), and use prompts, workspace context, and outputs to train and improve Google products and ML models.** | Google does **NOT** use Paid API prompts or responses to train models. | **STRICTLY PROHIBITED** from processing customer PII, private workspace research notes, confidential agency client data, or EU/UK GDPR personal data on the Free tier. |
| **Permitted Scope on Free Tier** | 1) `$0` read-only model metadata verification (`GET /v1beta/models/{model}`) — sends **zero** user/customer data.<br>2) Future internal owner-only tests using strictly **synthetic, non-sensitive public sample data** (only if separately authorized). | Eligible for commercial customer AI summaries **after** Privacy Policy sub-processor disclosure and `10/10` governance checklist sign-off. | Keep `PROVIDER_GEMINI_ENABLED=false` for all customers until Paid API tier is active, privacy notice names Google as an AI sub-processor, and `10/10` checklist is approved. |
| **Quota Scope & Rate Limits** | Free quotas apply **per Google AI Studio project** (not per API key) with strict RPM/RPD limits. Linking a billing account permanently replaces Free tier quotas with metered billing. | Pay-as-you-go metered billing bounded by Viewora's PostgreSQL daily/monthly caps. | Never attach a billing account until owner approves paid AI activation and confirms `AI_DAILY_BUDGET_USD=0.50` & `AI_MONTHLY_BUDGET_USD=5`. |
| **Private Notes Isolation** | Enforced by code (`allowPrivateNotesInContext: false` default in [studio.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/ai/studio.ts)). | Same opt-in guard + Paid API no-training terms. | Maintain strict private-notes opt-out by default; never transmit private notes on Free tier. |

---

## 8. Regression Testing Verification

All checks executed on **30 November 2026** (zero live Gemini calls, zero deployments):

| Check | Result | Evidence |
| :--- | :---: | :--- |
| `npm run typecheck` | **PASS (`0`)** | `tsc --noEmit` — `0` errors |
| `npm run lint` | **PASS (`0`)** | `eslint .` — `0` errors, `0` warnings |
| `npm test` | **PASS (`0`)** | **27/27 test suites, 143/143 tests passed** (all 138 prior tests preserved + 5 new tests in [gemini.test.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/ai/gemini.test.ts)) |
| `npm run build` | **PASS (`0`)** | Next.js `15.5.29`, **323/323** pages/routes compiled cleanly |
| `npm audit` & `npm audit --omit=dev` | **PASS (`0`)** | `0` vulnerabilities |
| `npm run db:hosted:health` | **HEALTHY (`0`)** | Neon PostgreSQL `18.7`, `users: 1`, `plans: 5`, `featureFlags: 5` |

---

## 9. Genuine Remaining Blockers & Owner Next Steps

1. **Add Missing Vercel Production Config Variables (Owner Action):**
   - Add `GEMINI_MODEL=gemini-3.5-flash-lite` (`Config`, Production).
   - Confirm `AI_DAILY_BUDGET_USD=0.50` (`Config`, Production).
   - Add `AI_MONTHLY_BUDGET_USD=5` (`Config`, Production).
   - Keep `PROVIDER_GEMINI_ENABLED=false`.
2. **Authorize One Controlled Production Deployment:**
   - The new Super Admin Gemini read-only `$0` verifier, PostgreSQL persistence (`gemini_connection_verification_v1`), header-only `x-goog-api-key` hardening, and Gemini Control Panel are verified locally (`143/143` tests) and await separate owner authorization to deploy to `https://instagram1-beta.vercel.app`.
3. **Execute `$0` Read-Only Verification Post-Deployment:**
   - After deploying (with `PROVIDER_GEMINI_ENABLED=false`), click **`Verify Read-Only Model Metadata ($0)`** in the Super Admin Console to confirm `CONNECTION: VERIFIED`, `STORAGE: PostgreSQL`, and `contentGenerationsStarted: 0`.
4. **Before Any Customer AI Activation (Future):**
   - Upgrade Google AI Studio project to Paid API tier (eliminating Free-tier training/human-review terms), update Viewora's Privacy Policy to disclose Google Gemini as an AI sub-processor, and complete all `10/10` items in the Gemini governance checklist.
