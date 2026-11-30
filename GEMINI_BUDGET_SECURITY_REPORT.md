# VIEWORA — GEMINI BUDGET SECURITY REPORT

**Date:** 30 November 2026  
**Configured Application Caps:** `$1.00 / day` (`AI_DAILY_BUDGET_USD=1`) · `$5.00 / month` (`AI_MONTHLY_BUDGET_USD=5`)  
**Current Expenditure:** `$0.00` (Neon PostgreSQL `operational_metrics` count = `0`)  
**Primary Implementation Files:**
- [distributed-store.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/integrations/distributed-store.ts)
- [financial-controls.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/integrations/financial-controls.ts)
- [gateway.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/integrations/gateway.ts)
- [gemini.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/ai/gemini.ts)
- [studio.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/ai/studio.ts)
- [gemini.test.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/ai/gemini.test.ts)

---

## 1. Multi-Layer AI Cost Protection Matrix (Task 4)

| Control | Implementation | Verification |
| :--- | :--- | :---: |
| **Application Daily & Monthly Budgets** | `AI_DAILY_BUDGET_USD=1` (`$1/day`), `AI_MONTHLY_BUDGET_USD=5` (`$5/month`) | **VERIFIED** (`vercel env ls production` + `gemini.test.ts`) |
| **Distributed PostgreSQL Reservations** | `reserveDistributedApiBudget({ providerId: 'gemini_ai', ... })` executes under `SELECT pg_advisory_xact_lock(hashtext('viewora:distributed_api_budget'))` against `cost_budgets` & `operational_metrics` | **VERIFIED** |
| **Lowest-Applicable Limit Precedence** | Enforces `min(Global Cap [$15/d, $200/mo], Provider Cap [$1/d, $5/mo], DB cost_budgets override)` + per-user atomic membership quota | **VERIFIED** |
| **Cross-Instance Concurrency Guard** | Primary: PostgreSQL advisory lock serializes parallel Vercel serverless requests; Secondary: synchronous `inFlightReservedUsd` reservation in [gemini.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/ai/gemini.ts) | **VERIFIED** (2 parallel `$0.65` calls vs `$1.00` cap → 1 allowed, 1 blocked) |
| **Fail-Closed on Budget Store Outage** | `gateway.ts` returns **HTTP `503`** if PostgreSQL reservation throws on any paid call; `studio.ts` tags `budget_store_unavailable_fail_closed` instead of failing open | **VERIFIED** |
| **Spending Alerts (50%, 75%, 90%, 100%)** | `evaluateBudgetUtilization()` returns `ok`, `alert_50`, `alert_75`, `alert_90`, `hard_limit_100` (`blocked: true` at 100%) and surfaces live alert badges in Super Admin Control Panel | **VERIFIED** (`gemini.test.ts`) |
| **No Automatic Paid-Model Upgrades or Fallback** | `GEMINI_APPROVED_LOW_COST_MODELS` + `isAllowedLowCostGeminiModel()` blocks unapproved Pro/Ultra models (e.g., `gemini-3.1-pro-preview`, `gemini-2.5-pro`) without making any network call; failures ONLY fall back to `$0` local deterministic templates | **VERIFIED** (`gemini.test.ts`) |
| **Idempotent Settlement, Refund & Expiry Recovery** | `reconcileApiSpendReservation()` settles exact token cost or refunds failed holds idempotently by `reservationId`; `recoverExpiredDistributedReservations()` automatically reclaims stale holds from crashed instances | **VERIFIED** (`apify.test.ts` & `gateway.ts`) |
| **Atomic Membership Monthly Quotas** | `reserveAtomicAiMonthlyQuota()` (`pg_advisory_xact_lock('viewora:ai_quota:{userId}')` under RLS): Free `0`, Starter `3`, Premium `15`, Pro `50`, Agency `150` | **VERIFIED** (`catalog.ts` & `studio.ts`) |
| **Persistent Emergency Kill Switch** | One-click `Emergency Disable Gemini` in Super Admin Panel writes `kill_switch_active = true` to PostgreSQL `cost_budgets` (`scope: 'provider:gemini_ai'`), halting all instances immediately | **VERIFIED** |

---

## 2. AI Capability Readiness & Provenance Audit (Task 5)

All 10 Viewora AI workflow domains were audited across [studio.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/ai/studio.ts), [gemini.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/ai/gemini.ts), [conversations.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/ai/conversations.ts), [studio/route.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/app/api/ai/studio/route.ts), and [report/route.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/app/api/ai/report/route.ts):

| Viewora AI Capability | Backing Module / ID | Provenance & Non-Fabrication Posture |
| :--- | :--- | :--- |
| **AI Intelligence Studio** | `/api/ai/studio` (`AI_CAPABILITY_CATALOG`, 12 capabilities) | Returns explicit `contentOrigin: 'template_generated'` while Gemini is disabled; `requiresHumanReview: true`; unauth blocked (`HTTP 401`) |
| **Research Assistant** | `conversations.ts` (`create_conversation`, `send_message`) | Private notes strictly opt-in (`allowPrivateNotesInContext: false` default); persisted per-user under RLS |
| **Profile Analysis** | `profile_intelligence_summary`, `profile_performance` | Missing metrics listed explicitly in `unavailableFields` / `dataLimitations`; never fabricated |
| **Competitor Intelligence** | `competitor_research_summary`, `competitor_comparison` | Flags provenance or date-window mismatches rather than fabricating comparisons |
| **Content Recommendations & Ideas** | `content_strategy_recommendations`, `campaign_planning_assistance` | Derived strictly from observed cadence & format distribution |
| **Caption Generation** | `caption_assistance` | Input sanitized (`sanitizeUntrustedAiContext`), prompt injection patterns neutralized |
| **Hashtag Recommendations** | `hashtag_research_assistance` | Anchored to observed public post tags only |
| **Executive Summaries** | `executive_report_summary`, `weekly_executive_summary` | Includes mandatory methodology disclosures & provenance labels |
| **Report Generation** | `/api/ai/report` (`generateAiProfileReport`) | Strict Zod JSON schema validation (`structuredAiReportSchema`), header-only `x-goog-api-key`, `$0` deterministic fallback when disabled/demo/capped |
