# VIEWORA — Apify Primary Data Provider Activation Readiness Report

**Date:** 2026-11-30  
**Provider Evaluated:** Apify (https://apify.com/) — Server-Side REST API v2 (`apify_public_instagram`)  
**Current Activation Status:** **DISABLED & COMPLIANCE-GATED** (`PROVIDER_APIFY_ENABLED=false`, zero subscriptions purchased, zero paid credits consumed, zero credentials exposed, zero unauthorized deployments).

---

## 1. Executive Readiness Summary

The Apify integration adapter, approved-Actor allowlist, cost/budget guardrails, Super Admin management console, mocked contract test suite, and complete evaluation/compliance documentation are **implemented and verified**. Live activation remains strictly blocked by legal/commercial authorization and owner account provisioning.

| Workstream | Status | Key Outcome |
|---|---|---|
| **Task 1 — Apify Actor Evaluation** | **COMPLETED** | Evaluated all 9 Apify-maintained Actors; recommended **minimum 3-Actor core** (`instagram-profile-scraper`, `instagram-reel-scraper`, `instagram-hashtag-scraper`) + 2 optional expansion (`instagram-post-scraper`, `instagram-search-scraper`); excluded `instagram-scraper` (costly overlap), `instagram-comment-scraper` (high GDPR PII risk), `facebook-ads-scraper`, and `google-search-scraper`. → [APIFY_ACTOR_COMPARISON.md](file:///c:/Users/Scorpio/Videos/Instagram/APIFY_ACTOR_COMPARISON.md) |
| **Task 2 — Server-Side Apify Adapter** | **IMPLEMENTED (DISABLED)** | Built [src/lib/providers/apify.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/providers/apify.ts) with strict `PROVIDER_APIFY_ENABLED=false`, server-side `Authorization: Bearer` header ONLY, SSRF allowlist (`api.apify.com`), async run→poll→dataset coordination, Zod validation, retries/timeout, `Idempotency-Key`, `verifyApifyWebhookRequest()`, and `apify_api_*` log redaction. |
| **Task 3 — Viewora Feature Mapping** | **COMPLETED** | Mapped all 13 Viewora features to approved Actors with honest disclosure of unsupported fields (private accounts, Stories, reach/impressions, audience demographics, pre-observation history). Enforced `historicalTrend: []` invariant (zero fabricated growth). → [APIFY_INTEGRATION_PLAN.md](file:///c:/Users/Scorpio/Videos/Instagram/APIFY_INTEGRATION_PLAN.md) |
| **Task 4 — API Cost Optimization** | **IMPLEMENTED & MODELED** | Implemented daily/monthly caps, native `maxTotalChargeUsd` + `maxItems`, duplicate in-flight coalescing, tenant-scoped TTL caching, distributed reservation + actual `usageTotalUsd` settlement/refund, and emergency kill switches. Modeled 100 / 1,000 / 10,000 customer scenarios. → [APIFY_COST_ANALYSIS.md](file:///c:/Users/Scorpio/Videos/Instagram/APIFY_COST_ANALYSIS.md) |
| **Task 5 — Super Admin Management** | **IMPLEMENTED** | Added consolidated **Apify Primary Public Data Provider Control Panel** inside Super Admin Integration Center (`/api/admin/integrations`, `/api/admin/overview`, `/api/admin/actions`, [AdminConsole.tsx](file:///c:/Users/Scorpio/Videos/Instagram/src/components/admin/AdminConsole.tsx)) with masked token status, approved Actors table, API/run/result/failure metrics, estimated vs confirmed USD, daily/monthly caps, cache hit rate, durable emergency disable toggle, and 10-point activation checklist. |
| **Task 6 — Security & Compliance Review** | **COMPLETED (HARD BLOCKER DOCUMENTED)** | Audited Instagram/Meta Terms, Apify Terms, GDPR/LGPD/CCPA, copyright/media redistribution, and Meta App Review conflict risk. Public visibility / Store availability is explicitly NOT treated as commercial authorization. → [APIFY_COMMERCIAL_DATA_COMPLIANCE.md](file:///c:/Users/Scorpio/Videos/Instagram/APIFY_COMMERCIAL_DATA_COMPLIANCE.md) |
| **Task 7 — Testing & Documentation** | **PASS (131/131 TESTS)** | Added 6 mocked contract & integration tests in [src/lib/providers/apify.test.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/providers/apify.test.ts) consuming `\$0` credits; preserved all 125 baseline tests; created all 6 required markdown reports. |

---

## 2. Verification & Regression Evidence

| Verification Check | Command / Target | Result | Measured Evidence |
|---|---|---|---|
| **TypeScript Typecheck** | `npm run typecheck` | **PASS** | `tsc --noEmit` — `0` errors |
| **ESLint** | `npm run lint` | **PASS** | `eslint .` — `0` errors, `0` warnings |
| **Automated Test Suite** | `npm test` | **PASS** | **26/26 test files**, **131/131 tests passed** (125 baseline preserved + 6 new Apify contract/integration tests, `\$0` paid credits) |
| **Production Build** | `npm run build` | **PASS** | Next.js `15.5.29`, **322/322 static pages** compiled cleanly (`14.1s`) |
| **Dependency Security Audits** | `npm audit` & `npm audit --omit=dev` | **PASS** | `0` vulnerabilities (all & production-only) |
| **Hosted Neon PG `18.7`** | `npm run db:hosted:health` | **PASS** | `healthy` (`users: 1`, `plans: 5`, `featureFlags: 5`) |
| **Local PostgreSQL `14.25`** | `npm run db:health` | **NOT RUNNING LOCALLY** | Local Windows PostgreSQL service at `127.0.0.1:5432` was stopped following system restart (local DB files untouched & preserved; start Windows PostgreSQL service when local dev is needed) |

---

## 3. Genuine Blockers Preventing Live Activation Today

1. **Legal & Commercial Authorization Blocker (Critical):** Neither Apify's Terms of Service nor public profile visibility grants permission under Instagram/Meta Terms of Use to scrape, store, commercially display, or export Instagram data in a SaaS platform. Written legal counsel clearance (plus strategic decision on Meta Official App Review compatibility) is required before enabling any Actor.
2. **Privacy & Opt-Out Infrastructure (Pre-Activation):** Before activating public profile collection across EU/UK/BR/US users, Viewora must execute Apify's DPA, update `/en/privacy` and `/en/data-transparency`, complete a GDPR/LGPD Legitimate Interest Assessment, and add a public-handle opt-out/suppression list.
3. **Cross-Instance Shared Cache (Required Above ~500 Active Users):** Current process-local cache resets across Vercel serverless cold starts. Provisioning Upstash Redis or PostgreSQL-backed response caching is required to sustain the modeled `55–70%` cache hit rate and keep unit economics predictable.
4. **Owner Account, Budget Approval & Deployment Gate:** No Apify account has been created, no subscription purchased, no `APIFY_API_TOKEN` provisioned, and no Vercel deployment executed.

---

## 4. Exact Remaining Owner Actions

1. **Obtain Legal Counsel Review:** Review [APIFY_COMMERCIAL_DATA_COMPLIANCE.md](file:///c:/Users/Scorpio/Videos/Instagram/APIFY_COMMERCIAL_DATA_COMPLIANCE.md) with counsel to decide between:
   - Proceeding with Apify for approved public profile workflows under counsel-approved terms + opt-out controls, **OR**
   - Prioritizing Official Meta Graph API (`meta_official` / `authorized_insights`) or a contracted commercial data vendor (`licensed_third_party`) if Meta App Review compatibility is paramount.
2. **Commit & Authorize Deployment (Only When Ready):** Commit the Apify preparation changes (with `PROVIDER_APIFY_ENABLED=false` remaining locked) when ready to surface the disabled Apify Control Panel in Super Admin Console.
3. **Provision Apify Safely (Only After Legal & Budget Sign-Off):** Follow [APIFY_CONFIGURATION_GUIDE.md](file:///c:/Users/Scorpio/Videos/Instagram/APIFY_CONFIGURATION_GUIDE.md) — set a hard Apify Console Usage Limit, configure `APIFY_API_TOKEN` & `APIFY_WEBHOOK_SECRET` as Vercel Secrets, verify all 10 Super Admin activation checklist gates, and pilot `apify/instagram-profile-scraper` first against authorized handles before scaling.

---

## 5. Complete Deliverable Index

1. [APIFY_INTEGRATION_PLAN.md](file:///c:/Users/Scorpio/Videos/Instagram/APIFY_INTEGRATION_PLAN.md)
2. [APIFY_ACTOR_COMPARISON.md](file:///c:/Users/Scorpio/Videos/Instagram/APIFY_ACTOR_COMPARISON.md)
3. [APIFY_COST_ANALYSIS.md](file:///c:/Users/Scorpio/Videos/Instagram/APIFY_COST_ANALYSIS.md)
4. [APIFY_CONFIGURATION_GUIDE.md](file:///c:/Users/Scorpio/Videos/Instagram/APIFY_CONFIGURATION_GUIDE.md)
5. [APIFY_COMMERCIAL_DATA_COMPLIANCE.md](file:///c:/Users/Scorpio/Videos/Instagram/APIFY_COMMERCIAL_DATA_COMPLIANCE.md)
6. [APIFY_ACTIVATION_READINESS_REPORT.md](file:///c:/Users/Scorpio/Videos/Instagram/APIFY_ACTIVATION_READINESS_REPORT.md)
