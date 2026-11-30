# VIEWORA — Apify Primary Public Data Provider Integration Plan

**Date:** 2026-11-30  
**Provider Evaluated:** Apify (https://apify.com/) — Server-Side REST API v2  
**Current Activation Status:** **PREPARED & STRICTLY DISABLED** (`PROVIDER_APIFY_ENABLED=false`, zero Apify credits consumed, zero subscriptions purchased, zero unauthorized deployments).

---

## 1. Architectural Overview

Viewora integrates Apify as a modular, strictly server-side provider (`apify_public_instagram`) inside the existing **External API Integration Gateway**, **Provider Registry**, **PostgreSQL Financial Controls**, and **Super Admin Integration Center** — preserving independent Neon PostgreSQL 18.7, authentication, RLS policies, membership entitlements, and all non-Apify adapters.

```
Customer / Workspace Request
   │
   ▼
Membership Quota & Entitlement Gate (Free / Starter / Premium / Pro / Agency)
   │
   ▼
ProviderRegistry (Meta Official -> Authorized Insights -> Apify -> Licensed 3P -> Public Dataset -> Demo [dev only])
   │
   ▼
ApifyPublicInstagramProvider (src/lib/providers/apify.ts)
   ├── 1. Strict Gate: PROVIDER_APIFY_ENABLED === 'true' && APIFY_API_TOKEN present && Not Kill-Switched
   ├── 2. Approved Actor Allowlist Check (5 Apify-maintained Actors only; all others HTTP 403)
   ├── 3. Daily / Monthly USD Budget Gate + Per-Run `maxTotalChargeUsd` & `maxItems` Clamping
   ├── 4. ExternalApiGateway: Tenant-Scoped TTL Cache (1800s) + In-Flight Deduplication + Rate Limit + Circuit Breaker
   ├── 5. SSRF Allowlist (`https://api.apify.com` ONLY) + `Authorization: Bearer` Header ONLY (never `?token=`)
   ├── 6. Async Run Coordination: POST /v2/acts/{slug}/runs -> Poll /v2/actor-runs/{id} -> GET /v2/datasets/{id}/items
   ├── 7. Strict Zod Validation + Bounded JSON Read (1 MB ceiling)
   ├── 8. Cost Reconciliation: Settle actual `usageTotalUsd` vs reserved estimate (refund failed runs)
   └── 9. Strict Provenance Normalization (`live` / `cached` / `estimate` / `unavailable`, `historicalTrend: []`)
```

---

## 2. Implemented Engineering Components

| Component | File | Purpose |
|---|---|---|
| **Environment Schema** | [src/lib/env.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/env.ts), [.env.production.example](file:///c:/Users/Scorpio/Videos/Instagram/.env.production.example) | Declares `APIFY_API_TOKEN`, `PROVIDER_APIFY_ENABLED=false`, `APIFY_DAILY_BUDGET_USD`, `APIFY_MONTHLY_BUDGET_USD`, `APIFY_MAX_COST_PER_RUN_USD`, `APIFY_MAX_RESULTS_PER_RUN`, `APIFY_WEBHOOK_SECRET`, `APIFY_POLL_INTERVAL_MS`, `APIFY_MAX_RUN_WAIT_MS`. |
| **Gateway Registration & SSRF** | [types.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/integrations/types.ts), [catalog.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/integrations/catalog.ts), [ssrf.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/integrations/ssrf.ts), [credentials.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/integrations/credentials.ts), [router.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/integrations/router.ts) | Registers `apify_public_instagram`, restricts outbound hosts to `api.apify.com`, adds `apify_api_*` token redaction, and sets conservative default commercial rights (`saasRedistributionAllowed: false`, `exportAllowed: false`, `aiProcessingAllowed: false`) pending legal review. |
| **Apify Adapter & Telemetry** | [src/lib/providers/apify.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/providers/apify.ts) | Implements approved Actor registry, async run lifecycle, Zod schemas, provenance-safe normalization, private account refusal, cost settlement, timing-safe webhook verification, masked credential reporting, and Super Admin snapshot. |
| **Provider Registry Wiring** | [src/lib/providers/registry.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/providers/registry.ts), [src/lib/providers/index.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/providers/index.ts) | Registers `ApifyPublicInstagramProvider` (strictly inactive while `PROVIDER_APIFY_ENABLED=false`). |
| **Super Admin Integration Center** | [admin/integrations/route.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/app/api/admin/integrations/route.ts), [admin/overview/route.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/app/api/admin/overview/route.ts), [admin/actions/route.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/app/api/admin/actions/route.ts), [AdminConsole.tsx](file:///c:/Users/Scorpio/Videos/Instagram/src/components/admin/AdminConsole.tsx) | Consolidates Apify readiness, approved Actors, masked token status, API/run/result/error telemetry, estimated vs. confirmed `usageTotalUsd`, daily/monthly caps, cache hit rate, durable emergency kill switch, and 10-point activation checklist. |
| **Mocked Contract Tests** | [src/lib/providers/apify.test.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/providers/apify.test.ts) | Validates disabled default, allowlist enforcement, async lifecycle, Bearer transport, `maxTotalChargeUsd`, caching, private account refusal, zero fabricated history, budget/kill-switch gates, token redaction, and webhook verification without spending paid credits. |

---

## 3. Viewora Feature Mapping & Honest Limitations (Task 3)

All provenance labels (`live`, `cached`, `estimate`, `demo`, `unavailable`) are strictly preserved. **Metrics are never fabricated.**

| Viewora Feature | Approved Apify Actor(s) | Supported Public Fields | Provenance Label | Unsupported / Missing Fields (Honest Disclosure) |
|---|---|---|---|---|
| **Public Instagram Viewer** | `apify/instagram-profile-scraper` | Username, display name, bio, external URL, verified/business flags, public counts, latest ~12 public post metadata | `live` / `cached` | Private accounts (`private_account` refusal); Stories; anonymous Story viewing; direct media re-hosting |
| **Profile Analyzer** | `apify/instagram-profile-scraper` | Follower/following/post ratios, verification, category, public posting cadence, bio completeness | `live` / `cached` / `estimate` | Account reach, impressions, profile visits, audience demographics (age/gender/country), contact emails |
| **Bio Analyzer** | `apify/instagram-profile-scraper` | Raw biography text, external link presence, CTA/hashtag parsing | `live` / `cached` | Link-in-bio click-through metrics |
| **Engagement Calculator** | `apify/instagram-profile-scraper` (+ optional `post-scraper`) | Public likes + comments over latest public posts divided by followers | `estimate` (derived from `live`/`cached`) | Saves, shares, reach-based ER (ER by Reach), hidden/disabled like counts |
| **Post Analyzer** | `apify/instagram-post-scraper` (or profile latest 12) | Post type (`image`/`carousel`/`reel`), caption, hashtags, likes, comments, publish timestamp | `live` / `cached` | Impressions, saves, shares, swipe-through rate, unauthorized media redistribution |
| **Hashtag Research** | `apify/instagram-hashtag-scraper` | Top/recent public hashtag post samples, co-occurring hashtags, engagement benchmarks | `live` / `cached` / `estimate` | Internal Instagram hashtag shadowban/restriction flags, real-time search impression volume |
| **Reels Analytics** | `apify/instagram-reel-scraper` | Public plays/views, likes, comments, duration, audio/music metadata, caption & hashtags | `live` / `cached` | Average watch time, retention curve, replays, shares, saves |
| **Competitor Intelligence** | `apify/instagram-profile-scraper` + `reel-scraper` | Side-by-side comparison of public follower counts, posting frequency, format mix, estimated ER | `live` / `cached` / `estimate` | Competitor ad spend, reach, Story activity, paid boost attribution |
| **Influencer Analysis** | `apify/instagram-profile-scraper` + `post-scraper` | Public engagement consistency, cadence, category, verified status, branded hashtag mentions | `live` / `cached` / `estimate` | Audience authenticity / bot audit (requires owned insights or specialized verified data), audience location |
| **Research Workspace Pro** | All approved core Actors | Saved public profiles, folders, private workspace notes, tags, comparison projects | `live` / `cached` | Private profile monitoring, real-time webhook push from Instagram |
| **Historical Analytics** | `apify/instagram-profile-scraper` + PostgreSQL `profile_snapshots` | Time-series charts built **exclusively from recorded Viewora observations** stored over time | `cached` (recorded observations) | Backfilled pre-onboarding history — `historicalTrend` starts strictly empty (`[]`) until multiple real observations are recorded |
| **Report Builder** | Outputs from workspace observations | Structured PDF/CSV client reports carrying explicit provenance badges and timestamps | Preserves source class | **Export & commercial display remain compliance-gated (`exportAllowed: false`) until legal counsel approves** |
| **Automation Center** | Scheduled refresh via `BACKGROUND_JOBS_ENABLED` | Periodic re-observation of saved public handles within membership & budget caps | `cached` | Remains disabled (`BACKGROUND_JOBS_ENABLED=false`) until worker infrastructure & Apify legal approval are active |

---

## 4. Phased Activation Sequence (Gated — Not Active Today)

1. **Legal & Compliance Gate (Blocker #1):** Counsel completes [APIFY_COMMERCIAL_DATA_COMPLIANCE.md](file:///c:/Users/Scorpio/Videos/Instagram/APIFY_COMMERCIAL_DATA_COMPLIANCE.md) review of Meta/Instagram Terms, Apify Terms, GDPR/CCPA, and copyright media handling; owner marks all 10 governance checks in Super Admin Integration Center.
2. **Account & Hard Spending Ceiling Setup:** Owner creates one Apify account, sets an Apify-platform hard monthly usage ceiling, generates one server-side `APIFY_API_TOKEN`, and provisions conservative Vercel secrets (`APIFY_DAILY_BUDGET_USD=5`, `APIFY_MONTHLY_BUDGET_USD=25`, `APIFY_MAX_COST_PER_RUN_USD=0.25`, `APIFY_MAX_RESULTS_PER_RUN=20`).
3. **Core-3 Pilot Activation:** Enable ONLY `apify/instagram-profile-scraper` first against owner-authorized test handles; reconcile actual `usageTotalUsd` against Apify billing dashboard.
4. **Controlled Expansion:** Add `apify/instagram-reel-scraper` and `apify/instagram-hashtag-scraper` only after cache hit rate (`>= 60%`) and unit economics are verified.
