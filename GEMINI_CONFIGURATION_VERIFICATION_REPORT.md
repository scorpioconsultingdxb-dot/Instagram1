# VIEWORA — GEMINI CONFIGURATION VERIFICATION REPORT

**Date:** 30 November 2026  
**Production URL:** https://instagram1-beta.vercel.app  
**Active Deployment:** `dpl_z7N1tq7AZKrfDJFLuZ6mCzvEsFzs` (`READY`)  
**Gemini Runtime Status:** `CONFIGURED — DISABLED` (`PROVIDER_GEMINI_ENABLED=false`)  
**Google AI Studio Tier:** **Free Tier** (`$0.00` spent, `0` AI generations executed)

---

## 1. Vercel Production Environment Variable Verification (Task 1)

Verified via authenticated `vercel env ls production` on **30 November 2026** without ever displaying, printing, downloading, or logging secret values:

| Environment Variable | Present in Vercel Prod | Type | Scope | Verified Posture |
| :--- | :---: | :---: | :---: | :--- |
| `GEMINI_API_KEY` | **YES** | `Secret` (`Hidden`) | Production | Server-only credential; transmitted strictly via `x-goog-api-key` header (never query string) |
| `PROVIDER_GEMINI_ENABLED` | **YES** | `Secret` (`Hidden`) | Production | Confirmed `false`; live AI generation strictly blocked |
| `AI_DAILY_BUDGET_USD` | **YES** | `Config` | Production | Owner-configured `$1` daily application cap |
| `AI_MONTHLY_BUDGET_USD` | **YES** | `Config` | Production | Owner-configured `$5` monthly application cap |
| `GEMINI_MODEL` | **YES** | `Config` | Production | Owner-configured model override (codebase fallback: `gemini-3.5-flash-lite`) |

All other external providers (`PROVIDER_APIFY_ENABLED`, `PROVIDER_META_ENABLED`, `PROVIDER_AUTHORIZED_INSIGHTS_ENABLED`, `PROVIDER_LICENSED_THIRD_PARTY_ENABLED`, `PROVIDER_PUBLIC_DATASET_ENABLED`, `PROVIDER_RESEND_ENABLED`), `PAYMENTS_ENABLED`, `VIEWORA_ENABLE_DEMO_PROVIDER`, and `PUBLIC_REGISTRATION_ENABLED` remain preserved and disabled. `DATABASE_ADMIN_URL` remains absent from runtime.

---

## 2. Official Gemini Model Eligibility & Adapter Compatibility

Verified against official Google Gemini API documentation (`ai.google.dev/gemini-api/docs/models` & `pricing`):

| Model ID | Status | Free Tier Eligible | Paid Standard Reference | Viewora Allowlist |
| :--- | :--- | :---: | :--- | :---: |
| **`gemini-3.5-flash-lite`** *(Recommended)* | **Current GA** | **Yes** (`$0` within RPM/RPD quotas) | `$0.30 / 1M` in · `$2.50 / 1M` out | **Approved (Default)** |
| **`gemini-3.1-flash-lite`** | **Current GA** | **Yes** (`$0` within RPM/RPD quotas) | `$0.25 / 1M` in · `$1.50 / 1M` out | **Approved** |
| **`gemini-3.8-flash`** | **Current GA** | Check per-project AI Studio limits | Balanced Flash tier | **Approved** |
| `gemini-2.5-flash-lite` / `gemini-2.5-flash` | Legacy / Deprecated for new selection | Legacy restricted | Legacy | Retained in allowlist solely for backwards compatibility; **prefer `gemini-3.5-flash-lite`** |
| `gemini-3.1-pro-preview` / `gemini-2.5-pro` | Paid / High-cost Pro tier | Restricted / Higher cost | Higher cost | **BLOCKED** — automatic paid-model upgrades strictly prohibited |

- **Additional Mandatory Configuration:** None required for `$0` read-only connection verification. All 5 Gemini environment variables are present in Vercel Production.
- **Adapter Compatibility:** [env.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/env.ts), [gemini.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/ai/gemini.ts), [studio.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/ai/studio.ts), [report/route.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/app/api/ai/report/route.ts), and [studio/route.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/app/api/ai/studio/route.ts) all read `GEMINI_API_KEY`, `PROVIDER_GEMINI_ENABLED`, `GEMINI_MODEL`, `AI_DAILY_BUDGET_USD`, and `AI_MONTHLY_BUDGET_USD` dynamically.

---

## 3. Free-Tier Data Privacy & Processing Review (Task 5)

Under **Google Gemini API Additional Terms of Service — Unpaid Services (Free Tier)**:
- Google may log, review (including human reviewers), and use Free-tier prompts, context, and responses to improve Google products and train ML models.
- **Binding Rule:** **Do NOT process real customer PII, private workspace research notes, confidential agency client data, or GDPR personal data on the Free tier.**
- Free tier is strictly safe for **`$0` read-only model metadata verification** (zero customer data sent) and non-sensitive synthetic internal evaluation.
- Before enabling `PROVIDER_GEMINI_ENABLED=true` for customers: (1) upgrade the Google AI Studio project to Paid API billing (stopping model-training use under Paid Services terms), (2) update Viewora's Privacy Policy to disclose Google Gemini as an AI sub-processor, and (3) complete all `10/10` items in the Gemini privacy & commercial readiness checklist.
