# VIEWORA — Apify Live Connection Verification & Persistence Report

**Date:** 2026-11-30  
**Live Verified Production URL:** https://instagram1-beta.vercel.app  
**Verified Live Deployment:** `dpl_D3HppPrkcqPBGSEvN41CX25yvy68`  
**Apify Operational Posture:** **`CONFIGURED — DISABLED`** (`PROVIDER_APIFY_ENABLED=false`, zero Actor runs, `\$0.00` spent)

---

## 1. Confirmed Live Owner Verification Results (30 November 2026)

The owner executed **`Verify Read-Only Connection ($0)`** inside the live Viewora Super Admin Console on 30 November 2026 with the following confirmed outcomes:

| Verification Item | Confirmed Live Result |
|---|---|
| **Connection Status** | **`CONNECTION: VERIFIED`** |
| **Provider Activation Badge** | **`CONFIGURED — DISABLED`** |
| **Authentication Method** | Server-side `Authorization: Bearer` header verified against `https://api.apify.com/v2` |
| **Account Limits Verified** | Apify Free plan (`\$5.00` monthly platform limit, `\$0.27` used, `\$4.73` remaining, `5` max concurrent runs, `7` days retention) |
| **Approved Actor Metadata** | `apify/instagram-profile-scraper` (`apify~instagram-profile-scraper`) verified accessible |
| **Actor Runs / Expenditure** | **`0` Actor runs** (`actorRunsStarted: 0`), **`\$0.00`** spent |
| **Configured Provider Limits** | Daily `\$1.00`, Monthly `\$4.00`, Max Cost/Run `\$0.10`, Max Results/Run `10` |

---

## 2. Task 1 — PostgreSQL Persistence Implementation (Survives Serverless Restarts & Reloads)

Previously, connection verification status was held only in process-local memory (`globalThis.__vieworaApifyConnectionStatus`), meaning a Vercel serverless cold start or container recycle reset the Super Admin badge to `unverified`.

### Completed Persistence Architecture (Zero Schema Migration Required)

| Component | File | Security & Durability Behavior |
|---|---|---|
| **PostgreSQL Persistence Repository** | [src/lib/db/repositories/apify.repo.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/db/repositories/apify.repo.ts) | Stores strictly sanitized verification records in `public.system_settings` under key `apify_connection_verification_v1` via `db.systemSetting.upsert()` (accessible to restricted `viewora_app` runtime role). |
| **Persisted Fields** | `PersistedApifyConnectionRecord` | `status` (`unverified`/`verified`/`failed`), `lastVerifiedAt`, `lastSuccessfulVerificationAt`, `lastFailedVerificationAt`, `verificationLatencyMs`, `readOnlyVerificationCount`, `tokenValid`, `planId`, `monthlyUsageUsd`, `maxMonthlyUsageUsd`, `remainingAllowanceUsd`, `maxConcurrentRuns`, `dataRetentionDays`, `approvedActorId`, `approvedActorAccessible`, `actorRunsStarted: 0`, redacted `note`, `storageBackend`. |
| **Zero Secret Storage Guarantee** | `sanitizeRecord()` + `redactSecretsAndPii()` | **NEVER** persists `APIFY_API_TOKEN`, `APIFY_WEBHOOK_SECRET`, raw headers, or full connection URIs. Scrubs any secret-like strings before writing. |
| **Hydration Across Cold Starts** | `loadApifyAdminSnapshot()` in [apify.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/providers/apify.ts), wired into `/api/admin/integrations`, `/api/admin/overview`, `/[locale]/admin/page.tsx`, `/[locale]/admin/[section]/page.tsx` | Automatically hydrates the latest persisted PostgreSQL record on every server render and API read, guaranteeing status, timestamps, account plan, remaining allowance, and read-only check counter survive Vercel serverless restarts and browser reloads. |
| **Immutable Audit Trail** | `verify_apify_connection` in [src/app/api/admin/actions/route.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/app/api/admin/actions/route.ts) | Writes an append-only `admin.apify_connection.verified_readonly` row to `public.audit_logs` (protected by `trg_audit_logs_immutable`) containing status, planId, remainingAllowanceUsd, latency, readOnlyVerificationCount, storageBackend, and `actorRunsStarted: 0`. |

### Deployment Note
This persistence upgrade is **verified locally** (pending owner authorization for the next controlled Vercel Production deployment; no unauthorized deployment was executed). Once deployed, one click of **`Verify Read-Only Connection ($0)`** persists the record into Neon PostgreSQL `neondb` permanently across all future cold starts.
