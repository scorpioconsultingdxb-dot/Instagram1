# VIEWORA — APIFY FINAL PRODUCTION DEPLOYMENT REPORT

**Date:** 30 November 2026  
**Production URL:** https://instagram1-beta.vercel.app  
**Vercel Deployment ID:** `dpl_AN9q4XjzSs2v7vyWB9XRfKAV8REr`  
**Vercel Inspect URL:** https://vercel.com/scorpioconsultingdxb-9036/instagram1/AN9q4XjzSs2v7vyWB9XRfKAV8REr  
**Deployment Status:** `READY` (`target: production`)  
**Apify Provider Status:** `CONFIGURED — DISABLED` (`PROVIDER_APIFY_ENABLED=false`)  
**Live Actor Runs / API Spend:** `0` runs / `$0.00` spent

---

## 1. Deployment Scope Shipped

Under explicit owner authorization, `vercel deploy --prod --yes` deployed the verified post-connection Apify hardening build containing:

1. **PostgreSQL Connection Verification Persistence** ([apify.repo.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/db/repositories/apify.repo.ts)): Persists sanitized read-only connection verification state in `public.system_settings` (`apify_connection_verification_v1`) with zero raw tokens stored, surviving serverless restarts and page reloads.
2. **Atomic Distributed Budget Security** ([distributed-store.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/integrations/distributed-store.ts), [financial-controls.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/integrations/financial-controls.ts), [gateway.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/integrations/gateway.ts)): PostgreSQL `pg_advisory_xact_lock` multi-instance spend reservations enforcing strict lowest-applicable Global + Provider + Platform Allowance limits, idempotency deduplication, atomic settlement/refund, automatic expired reservation recovery, and fail-closed HTTP `503` blocking on paid calls if the reservation store is unreachable.
3. **Effective Spending Limit Enforcement** ([apify.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/providers/apify.ts)): Strict lowest-applicable caps across Global, Provider, Actor, Membership, and Remaining Apify Platform Allowance (`<= $1/day`, `<= $4/month`, `<= $0.10/run`, `<= 10 results/run`, `<= $5` platform allowance).
4. **Upgraded Apify Super Admin Control Panel** ([AdminConsole.tsx](file:///c:/Users/Scorpio/Videos/Instagram/src/components/admin/AdminConsole.tsx)): Displays PostgreSQL vs. Process-Local storage backend, verification timestamps & latency, Account Plan & remaining allowance, Configured vs. Effective limits, separate Read-Only (`$0`) vs. Actor run counters, Estimated vs. Confirmed costs, direct Apify Console link, and `#apify-governance-checklist` jump.
5. **Owner-Only Controlled Pilot Console (Strictly Locked)** ([apify.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/providers/apify.ts), [actions/route.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/app/api/admin/actions/route.ts)): Requires `PROVIDER_APIFY_ENABLED=true`, separate `APIFY_CONTROLLED_PILOT_AUTHORIZED=true`, all `10/10` explicit commercial governance checks, `super_admin` session, explicit cost confirmation, and `1..5` handles (`<= 10` results, `<= $0.10`/run).

---

## 2. Pre-Deployment Verification Gate Results

| Verification Check | Command | Exit | Result |
| :--- | :--- | :---: | :--- |
| TypeScript Typecheck | `npm run typecheck` | `0` | `0` errors |
| ESLint Static Analysis | `npm run lint` | `0` | `0` errors, `0` warnings |
| Automated Test Suite | `npm test` | `0` | **26/26 suites, 138/138 tests passed** (all 136 baseline preserved + 2 new distributed budget & pilot security suites; `db-persistence.test.ts` 6/6 passed) |
| Production Build | `npm run build` | `0` | Next.js `15.5.29`, **323/323** pages/routes compiled cleanly |
| Dependency Audit (All) | `npm audit --json` | `0` | `0` vulnerabilities (`info:0, low:0, moderate:0, high:0, critical:0`) |
| Dependency Audit (Prod) | `npm audit --omit=dev --json` | `0` | `0` vulnerabilities |
| Hosted Neon PostgreSQL | `npm run db:hosted:health` | `0` | `healthy`, `users: 1`, `plans: 5`, `featureFlags: 5` |

---

## 3. Live Production Acceptance Verification (Task 3)

Executed against `https://instagram1-beta.vercel.app` on **30 November 2026 (`09:04:55–09:05:08 UTC`)**:

| Acceptance Check | Endpoint / Method | Observed Result | Status |
| :--- | :--- | :--- | :---: |
| Deployment Status | Vercel CLI `deploy --prod` | `dpl_AN9q4XjzSs2v7vyWB9XRfKAV8REr` (`READY`) | **PASS** |
| Health & Neon DB | `GET /api/health` | HTTP `200`, `status: "healthy"`, DB reachable (`300ms`), `secretLeak: false` | **PASS** |
| Restricted DB Role | Neon `SELECT current_user` | `db_user: "viewora_app"`, `db_name: "neondb"`, `PostgreSQL 18.7 (3190d2f)` | **PASS** |
| All 5 Languages | `GET /en`, `/pt-BR`, `/es`, `/fr`, `/de` | All 5 returned HTTP `200` (`~200–202 KB` HTML), `secretLeak: false` | **PASS** |
| All 9 Apify Env Vars | `vercel env ls production` | All 9 preserved (`APIFY_API_TOKEN` & `APIFY_WEBHOOK_SECRET` Hidden Secrets; `PROVIDER_APIFY_ENABLED` & 6 limit configs present) | **PASS** |
| Privileged Admin DB Isolation | `vercel env ls production` | `DATABASE_ADMIN_URL` absent from Production runtime | **PASS** |
| Public Registration Closed | `POST /api/auth/signup` | HTTP `403` (`REGISTRATION_CLOSED`) | **PASS** |
| Payments Disabled | `POST /api/billing/checkout` | HTTP `503` (`paymentsEnabled: false`) | **PASS** |
| Demo Provider Disabled | `GET /api/providers/health` | `demo_fixture: status="disabled", configured=false` | **PASS** |
| External Providers Disabled | `GET /api/providers/health` | `meta_official`, `authorized_insights`, `apify_public_instagram`, `licensed_third_party`, `permitted_public_dataset` ALL `disabled` | **PASS** |
| Controlled Pilot Locked | `POST /api/admin/actions` (`apify_pilot_run`, unauth) | HTTP `401` (`Authentication required.`), `apifyApprovalsCompletedCount: 0`, `apiSpendTotalUsd: 0` | **PASS** |
| Webhook Query-Secret Rejection | `POST /api/webhooks/apify?secret=fake` | HTTP `401` (`Unauthorized Apify webhook request.`) | **PASS** |

---

## 4. Persistent Connection Verification Readiness (Task 4 — Awaiting Owner Action)

Read-only inspection of Neon PostgreSQL `public.system_settings` confirms:
- `apify_connection_verification_v1` does **not** yet exist (`persistedApifyVerificationExists: false`), because the owner's earlier `$0` check ran against the previous deployment (`dpl_D3HppPrkcqPBGSEvN41CX25yvy68`) prior to PostgreSQL persistence shipping.
- The live Super Admin Console at **https://instagram1-beta.vercel.app/en/admin/integrations** is now deployed and ready for the owner to click **`Verify Read-Only Connection ($0)`** once.

**Owner Verification Checklist (After Clicking `Verify Read-Only Connection ($0)`):**
1. Confirm badge reads **`CONNECTION: VERIFIED`** and **`CONFIGURED — DISABLED`**.
2. Confirm **Storage Backend** displays **`PostgreSQL`** (stored in `public.system_settings`, zero raw tokens).
3. Confirm **Last Verified** timestamp, **Verification Latency (ms)**, **Account Plan (`FREE`)**, **Remaining Platform Allowance (`$4.73`)**, and **Read-Only Verification Count (`1`)** populate accurately.
4. Confirm an immutable **`admin.apify.connection_verified`** event appears in the Super Admin Audit Log (`actorRunsStarted: 0`).
5. **Reload the page (hard refresh / separate tab)** and confirm all verified metrics persist identically across serverless instances without re-calling Apify.
6. Confirm **zero** Instagram Actors were executed (`Actor Runs: 0`, `$0.00` spent).
