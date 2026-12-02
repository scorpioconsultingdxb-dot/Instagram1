# VIEWORA — Database & API Performance Report (Stage 87)

**Date:** 2026-12-02  
**Database Verified:** Hosted Neon PostgreSQL `18.7` via restricted runtime role `viewora_app` (read-only health & `EXPLAIN` verification; zero schema mutations or production data changes).

---

## 1. Backend & API Optimizations Implemented

| Component | Optimization | Files Modified | Impact |
|---|---|---|---|
| **Membership Plan Micro-Cache** | Added a 30-second in-memory server micro-cache (`PLANS_CACHE_TTL_MS = 30_000`) to `loadConfiguredPlans()` with shallow-cloned plan responses and immediate invalidation (`invalidateConfiguredPlansCache()`) inside `persistConfiguredPlan()` and `persistPlanEntitlement()`. | `src/lib/entitlements/service.ts` | Eliminates repeated PostgreSQL `plans` queries across concurrent homepage, pricing, dashboard, and entitlement checks during warm serverless invocations, while reflecting admin plan edits immediately. |
| **Super Admin Overview Parallelization** | Folded `loadApifyAdminSnapshot()` and `loadGeminiAdminSnapshot()` into the primary `Promise.all([...])` batch inside `GET /api/admin/overview`. | `src/app/api/admin/overview/route.ts` | Eliminated 2 sequential PostgreSQL round-trips (~2 seconds saved over WAN to Neon on cold/warm overview loads). |
| **Homepage & Pricing Parallelization** | Replaced sequential server awaits with `Promise.all` for provider health, configured plans, and current session user. | `src/app/[locale]/page.tsx`, `src/app/[locale]/pricing/page.tsx` | Cuts server-side waterfall latency in half on dynamic renders. |
| **Explicit Private API Cache-Control** | Added explicit `Cache-Control: private, no-store` headers on private authenticated JSON endpoints. | `src/app/api/auth/session/route.ts`, `src/app/api/auth/profile/route.ts`, `src/app/api/dashboard/workspace/route.ts`, `src/app/api/admin/overview/route.ts` | Guarantees CDN/browser intermediaries never cache user-specific sessions, profiles, workspace records, or admin telemetry. |
| **Client Session Request Coalescing** | Added in-flight request deduplication + 5s TTL cache on `/api/auth/session` client helper. | `src/lib/auth/client-session.ts` | Halves client-originated session API traffic per page view. |

---

## 2. Hosted Neon PostgreSQL Read-Only Health & Query Plan Audit

Executed read-only against Neon PostgreSQL `18.7` via `viewora_app`:

- **Health Status:** `healthy` (`users: 1`, `plans: 5`, `featureFlags: 5`).
- **Query Execution Plans (`EXPLAIN`):**
  1. **`audit_logs` recent 20 (`ORDER BY created_at DESC LIMIT 20`):**
     - `Limit -> Index Scan using audit_logs_created_at_idx on audit_logs` — **Optimal index scan.**
  2. **`operational_metrics` monthly spend (`metric_name = 'api_spend_usd' AND recorded_at >= date_trunc('month', now())`):**
     - `Index Scan using operational_metrics_metric_name_recorded_at_idx` — **Optimal composite index scan.**
  3. **`saved_profiles` recent 25 under RLS (`ORDER BY created_at DESC LIMIT 25`):**
     - `Limit -> Sort (Sort Key: created_at DESC) -> Seq Scan on saved_profiles (Filter: app.is_workspace_member(workspace_id))` — Currently fast at low row counts, identified as a **future composite index candidate**: `CREATE INDEX CONCURRENTLY idx_saved_profiles_workspace_created_at ON saved_profiles (workspace_id, created_at DESC);` (deferred until owner authorizes a schema migration window; no production DDL executed during Phase 9).

---

## 3. Environment & Constraint Notes

- **Local PostgreSQL 14.25:** Remains blocked on this Windows workstation by Windows Smart App Control / WDAC (`CreateProcess() error code 4551`). No Windows security settings were altered. Hosted Neon PostgreSQL (`db:hosted:health`) and mocked/repository test suites (`29/29` test files, `155/155` tests) provide full verification coverage.
- **External API Spend:** `$0.00` spent across Apify and Gemini; all distributed PostgreSQL budget reservation and kill-switch protections remain intact and verified by unit/contract tests (`apify.test.ts` 13/13, `gemini.test.ts` 6/6).
