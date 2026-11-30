# VIEWORA — EXTERNAL INTEGRATION STATUS MATRIX

**Date:** 30 November 2026  
**Live Production URL:** https://instagram1-beta.vercel.app  
**Active Deployment:** `dpl_AN9q4XjzSs2v7vyWB9XRfKAV8REr` (`READY`)  
**Hosted Database:** Neon PostgreSQL `18.7 (3190d2f)` via restricted `viewora_app` runtime role (`DATABASE_ADMIN_URL` absent from runtime)  
**Test & Security Baseline:** `26/26` test suites, **138/138 tests passing**, `323` production pages/routes, `0` npm vulnerabilities (all & prod), `$0.00` total API spend recorded.

---

## 1. Master External Provider & Subsystem Matrix

| Integration / Subsystem | Codebase ID / Flag | Credentials Configured | Runtime Status | Effective Spend Cap | Governance Checklist | Next Gate / Blocker |
| :--- | :--- | :---: | :--- | :--- | :---: | :--- |
| **Apify Public Instagram Actors** *(Primary Candidate)* | `apify_public_instagram` (`PROVIDER_APIFY_ENABLED=false`, `APIFY_CONTROLLED_PILOT_AUTHORIZED=false`) | **Yes** (`APIFY_API_TOKEN`, `APIFY_WEBHOOK_SECRET` in Vercel Secrets) | **CONFIGURED — DISABLED** (`$0` spent, `0` runs) | `<= $1/day`, `<= $4/mo`, `<= $0.10/run`, `<= 10 results/run`, `<= $4.73` platform remaining (PostgreSQL atomic) | `0 / 10` | 1) Owner clicks `Verify Read-Only Connection ($0)` to persist in Neon PG<br>2) Legal counsel commercial sign-off (`10/10`)<br>3) Separate owner pilot authorization |
| **Google Gemini AI Engine** *(Next Candidate)* | `gemini_ai` (`PROVIDER_GEMINI_ENABLED=false`) | No | **DISABLED** (transparent deterministic fallback active) | Configured default `$10/day`, `$150/mo`; recommended pilot `$1/day`, `$10/mo` | `0 / 10` | Follow [GEMINI_API_CONFIGURATION_GUIDE.md](file:///c:/Users/Scorpio/Videos/Instagram/GEMINI_API_CONFIGURATION_GUIDE.md); harden `x-goog-api-key` header + gateway routing + `$0` verifier prior to activation |
| **Meta Official Graph API** | `meta_official` (`PROVIDER_META_ENABLED=false`) | No | **DISABLED** | `$0` API fee (Meta App Review required) | `0 / 10` | Meta App Review & Business Verification |
| **Meta Authorized OAuth Insights** | `authorized_insights` (`PROVIDER_AUTHORIZED_INSIGHTS_ENABLED=false`) | No | **DISABLED** | `$0` API fee | `0 / 10` | Meta App Review (`instagram_basic`, `instagram_manage_insights`) |
| **Licensed Commercial Partner** | `licensed_third_party` (`PROVIDER_LICENSED_THIRD_PARTY_ENABLED=false`) | No | **DISABLED** | Per vendor SLA | `0 / 10` | Signed commercial redistribution/export SLA |
| **Permitted Public Dataset** | `permitted_public_dataset` (`PROVIDER_PUBLIC_DATASET_ENABLED=false`) | No | **DISABLED** | `$0` | `0 / 10` | Dataset license verification |
| **Resend Transactional Email** | `resend_email` (`PROVIDER_RESEND_ENABLED=false`, `EMAIL_NOTIFICATIONS_ENABLED=false`) | No | **DISABLED** | Tiered | `0 / 10` | Verified sending domain (SPF/DKIM/DMARC) + owner approval |
| **Stripe / Live Payments** | `PAYMENTS_ENABLED=false`, `NEXT_PUBLIC_PAYMENTS_ENABLED=false` | No | **DISABLED** (`HTTP 503`) | N/A | N/A | Commercial readiness & separate owner approval |
| **Public Registration** | `PUBLIC_REGISTRATION_ENABLED=false` | N/A | **CLOSED** (`HTTP 403`) | N/A | N/A | Owner launch authorization |
| **Internal Demo Fixtures** | `demo_fixture` (`VIEWORA_ENABLE_DEMO_PROVIDER=false`) | N/A | **DISABLED** | `$0` | N/A | Intentionally disabled in Production |
| **Background Jobs / Cron** | `BACKGROUND_JOBS_ENABLED=false` | No | **DISABLED** | N/A | N/A | Owner approval + `CRON_SECRET` |
| **Upstash Redis (Optional)** | `UPSTASH_REDIS_REST_URL` | No | **NOT CONFIGURED** (PostgreSQL coordination active) | N/A | N/A | Optional horizontal scaling only |

---

## 2. Database & Security Posture Summary

| Control | Live Verified State |
| :--- | :--- |
| **Hosted Production DB** | Neon PostgreSQL `18.7 (3190d2f)`, `healthy` (`300ms` via `/api/health`), `58` tables, `24` RLS policies |
| **Runtime DB Role Isolation** | Strictly `viewora_app`; `DATABASE_ADMIN_URL` absent from Vercel Production |
| **Local Dev DB (`14.25`)** | Local data intact; Windows Smart App Control / WDAC (`CreateProcess() error 4551`) blocks local child worker spawning — no Windows security protections disabled; hosted production unaffected |
| **Distributed Spend Protection** | Atomic PostgreSQL `pg_advisory_xact_lock`, lowest-applicable Global + Provider + Platform Allowance limits, idempotency deduplication, settlement/refund, expired reservation recovery, fail-closed HTTP `503` on reservation store outage |
| **Secret Exposure Audit** | Zero secrets leaked across `/api/health`, `/api/providers/health`, all 5 locales (`/en`, `/pt-BR`, `/es`, `/fr`, `/de`), webhook errors, and Neon `system_settings` |
| **Multilingual Availability** | All 5 locales (`en`, `pt-BR`, `es`, `fr`, `de`) live and returning `HTTP 200` |

---

## 3. Complete Deliverable Links

1. [APIFY_FINAL_PRODUCTION_DEPLOYMENT_REPORT.md](file:///c:/Users/Scorpio/Videos/Instagram/APIFY_FINAL_PRODUCTION_DEPLOYMENT_REPORT.md)
2. [APIFY_DISTRIBUTED_BUDGET_VERIFICATION_REPORT.md](file:///c:/Users/Scorpio/Videos/Instagram/APIFY_DISTRIBUTED_BUDGET_VERIFICATION_REPORT.md)
3. [APIFY_PILOT_SECURITY_ACCEPTANCE_REPORT.md](file:///c:/Users/Scorpio/Videos/Instagram/APIFY_PILOT_SECURITY_ACCEPTANCE_REPORT.md)
4. [GEMINI_API_CONFIGURATION_GUIDE.md](file:///c:/Users/Scorpio/Videos/Instagram/GEMINI_API_CONFIGURATION_GUIDE.md)
5. [VIEWORA_EXTERNAL_INTEGRATION_STATUS.md](file:///c:/Users/Scorpio/Videos/Instagram/VIEWORA_EXTERNAL_INTEGRATION_STATUS.md)
