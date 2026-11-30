# VIEWORA — EXTERNAL INTEGRATION STATUS MATRIX

**Date:** 30 November 2026  
**Live Production URL:** https://instagram1-beta.vercel.app  
**Active Deployment:** `dpl_z7N1tq7AZKrfDJFLuZ6mCzvEsFzs` (`READY`)  
**Hosted Database:** Neon PostgreSQL `18.7 (3190d2f)` via restricted `viewora_app` runtime role (`users: 1`, `superAdmins: 1`, `DATABASE_ADMIN_URL` absent from runtime)  
**Test & Security Baseline:** `27/27` test suites, **144/144 tests passing**, `323` production pages/routes, `0` npm vulnerabilities (all & prod), `$0.00` total API spend recorded.

---

## 1. Master External Provider & Subsystem Matrix

| Integration / Subsystem | Codebase ID / Flag | Credentials Configured | Persisted PG Verification | Runtime Status | Effective Spend Cap | Checklist | Next Gate / Blocker |
| :--- | :--- | :---: | :---: | :--- | :--- | :---: | :--- |
| **Apify Public Instagram Actors** | `apify_public_instagram` (`PROVIDER_APIFY_ENABLED=false`, `APIFY_CONTROLLED_PILOT_AUTHORIZED=false`) | **Yes** (Vercel Secrets) | **VERIFIED in Neon PG** (`2026-11-30T09:20:19Z`, `73ms`, `FREE` plan, `$4.7292` remaining, `2` `$0` checks, `0` runs) | **CONFIGURED — DISABLED** (`$0` spent) | `<= $1/d`, `<= $4/mo`, `<= $0.10/run`, `<= 10 res/run` | `0 / 10` | Legal counsel commercial sign-off (`10/10`) + separate owner pilot authorization |
| **Google Gemini AI Engine** | `gemini_ai` (`PROVIDER_GEMINI_ENABLED=false`) | **Yes** (`GEMINI_API_KEY` Secret + `GEMINI_MODEL` + `$1/$5` budgets in Vercel Prod) | **Ready — Pending Owner `$0` Click** (`gemini_connection_verification_v1 = null`) | **CONFIGURED — DISABLED** (transparent deterministic template active) | `<= $1/d`, `<= $5/mo`, 50/75/90/100% alerts, Flash/Flash-Lite allowlist only | `0 / 10` | 1) Owner clicks `Verify Read-Only Connection ($0)` in Super Admin<br>2) Paid API tier + Privacy Policy update + `10/10` checklist before customer activation |
| **Meta Official Graph API** | `meta_official` (`PROVIDER_META_ENABLED=false`) | No | N/A | **DISABLED** | `$0` (Meta App Review) | `0 / 10` | Meta App Review & Business Verification |
| **Meta Authorized OAuth Insights** | `authorized_insights` (`PROVIDER_AUTHORIZED_INSIGHTS_ENABLED=false`) | No | N/A | **DISABLED** | `$0` | `0 / 10` | Meta App Review (`instagram_basic`, `instagram_manage_insights`) |
| **Licensed Commercial Partner** | `licensed_third_party` (`PROVIDER_LICENSED_THIRD_PARTY_ENABLED=false`) | No | N/A | **DISABLED** | Per vendor SLA | `0 / 10` | Signed commercial redistribution/export SLA |
| **Permitted Public Dataset** | `permitted_public_dataset` (`PROVIDER_PUBLIC_DATASET_ENABLED=false`) | No | N/A | **DISABLED** | `$0` | `0 / 10` | Dataset license verification |
| **Resend Transactional Email** | `resend_email` (`PROVIDER_RESEND_ENABLED=false`, `EMAIL_NOTIFICATIONS_ENABLED=false`) | No | N/A | **DISABLED** | Tiered | `0 / 10` | Verified sending domain (SPF/DKIM/DMARC) + owner approval |
| **Stripe / Live Payments** | `PAYMENTS_ENABLED=false`, `NEXT_PUBLIC_PAYMENTS_ENABLED=false` | No | N/A | **DISABLED** (`HTTP 503`) | N/A | N/A | Separate owner approval |
| **Public Registration** | `PUBLIC_REGISTRATION_ENABLED=false` | N/A | N/A | **CLOSED** (`HTTP 403`) | N/A | N/A | Owner launch authorization |
| **Internal Demo Fixtures** | `demo_fixture` (`VIEWORA_ENABLE_DEMO_PROVIDER=false`) | N/A | N/A | **DISABLED** | `$0` | N/A | Intentionally disabled in Production |
| **Background Jobs / Cron** | `BACKGROUND_JOBS_ENABLED=false` | No | N/A | **DISABLED** | N/A | N/A | Owner approval + `CRON_SECRET` |

---

## 2. Complete Gemini Integration & Security Reports

1. [GEMINI_CONFIGURATION_VERIFICATION_REPORT.md](file:///c:/Users/Scorpio/Videos/Instagram/GEMINI_CONFIGURATION_VERIFICATION_REPORT.md)
2. [GEMINI_CONNECTION_READINESS_REPORT.md](file:///c:/Users/Scorpio/Videos/Instagram/GEMINI_CONNECTION_READINESS_REPORT.md)
3. [GEMINI_BUDGET_SECURITY_REPORT.md](file:///c:/Users/Scorpio/Videos/Instagram/GEMINI_BUDGET_SECURITY_REPORT.md)
4. [GEMINI_SUPER_ADMIN_CONTROL_PANEL_REPORT.md](file:///c:/Users/Scorpio/Videos/Instagram/GEMINI_SUPER_ADMIN_CONTROL_PANEL_REPORT.md)
5. [GEMINI_PRODUCTION_DEPLOYMENT_REPORT.md](file:///c:/Users/Scorpio/Videos/Instagram/GEMINI_PRODUCTION_DEPLOYMENT_REPORT.md)
6. [VIEWORA_EXTERNAL_INTEGRATION_STATUS.md](file:///c:/Users/Scorpio/Videos/Instagram/VIEWORA_EXTERNAL_INTEGRATION_STATUS.md)
