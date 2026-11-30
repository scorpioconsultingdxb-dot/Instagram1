# VIEWORA — APIFY FINAL PILOT READINESS REPORT

**Date:** 30 November 2026  
**Environment Audited:** Viewora Production Hardening Branch (Local Verified Build; Live Production remains `dpl_D3HppPrkcqPBGSEvN41CX25yvy68` at `https://instagram1-beta.vercel.app`)  
**Provider Status:** `CONFIGURED — DISABLED` (`PROVIDER_APIFY_ENABLED=false`)  
**Live Actor Runs Executed:** `0` (`$0.00` spent)  
**Pilot Execution Status:** **LOCKED / DISABLED** — Ready for controlled activation ONLY after legal commercial sign-off and separate owner authorization.

---

## 1. Executive Summary

Following the owner's confirmed live `$0` read-only Apify connection verification (`CONNECTION: VERIFIED`, `CONFIGURED — DISABLED`, `$0` Actor expenditure) on 30 November 2026, Viewora's Apify integration has been hardened end-to-end across PostgreSQL persistence, strict lowest-applicable spending limits, Super Admin observability, and a locked owner-only Controlled Pilot Console.

All **136/136 automated tests** across **26 test suites** pass (preserving all 133 baseline tests and adding 3 targeted tests covering 5-layer budget precedence, concurrent budget exhaustion protection, and Controlled Pilot locking), alongside clean `typecheck`, `lint`, `next build` (**323 routes/pages**), `0` npm vulnerabilities (all & production), and a healthy hosted Neon PostgreSQL `18.7` runtime.

**No deployment, Actor run, expenditure, compliance auto-approval, or security downgrade was performed.**

---

## 2. Owner-Only Controlled Pilot Preparation (Task 4)

A dedicated **Owner-Only Controlled Pilot Console** has been engineered in both the server layer and Super Admin UI, strictly scoped to a single approved Actor (`apify/instagram-profile-scraper`) and locked by default.

### 2.1 Hard Technical & Compliance Guardrails

| Guardrail | Implementation | Enforcement Layer |
| :--- | :--- | :--- |
| **Exclusive Actor Scope** | Hardcoded to `apify/instagram-profile-scraper` only | `evaluateApifyPilotGate()` ([apify.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/providers/apify.ts)) + `apify_pilot_run` ([actions/route.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/app/api/admin/actions/route.ts)) |
| **Access Control (No Public Access)** | Strictly restricted to authenticated `super_admin` sessions; zero public or customer-facing endpoints expose pilot execution | RBAC guard in `/api/admin/actions` + `evaluateApifyPilotGate()` |
| **Maximum Authorized Test Profiles** | Hard cap of `1..5` explicitly provided, normalized public handles per pilot run | Zod schema + server-side gate |
| **Maximum Results Per Run** | Hard cap `<= 10` (subject to lowest-applicable precedence: `min(10, effectiveLimits.maxResultsPerRun)`) | `computeEffectiveApifyLimits()` + `evaluateApifyPilotGate()` |
| **Maximum Cost Per Run** | Hard cap `<= $0.10` (subject to lowest-applicable precedence: `min(0.10, effectiveLimits.maxCostPerRunUsd)`) | `computeEffectiveApifyLimits()` + `evaluateApifyPilotGate()` |
| **Explicit Cost Confirmation** | Requires explicit operator checkbox (`costConfirmed: true`) before submission; server rejects `false` | UI confirmation + server validation |
| **Commercial Permissions Gate** | Requires `10/10` explicit approvals in `providerApprovals['apify_public_instagram']`; zero checks are ever auto-approved | `evaluateApifyPilotGate()` returns HTTP `403 PILOT_GATE_BLOCKED` |
| **Provider Enablement Gate** | Requires `PROVIDER_APIFY_ENABLED=true` AND valid server-only `APIFY_API_TOKEN` | Server-side gate + integration gateway |
| **Emergency Halt / Kill Switch** | Instant refusal if Global Kill Switch or Apify Provider Kill Switch is active | `defaultApiGateway` + `evaluateApifyPilotGate()` |
| **Private Account Refusal** | Accounts flagged `private: true` are immediately refused (`availability: 'private_account'`) with zero fabricated metrics | `ApifyPublicInstagramProvider.getPublicProfile()` |
| **Provenance & Data Integrity** | Every response carries explicit provenance (`providerId`, `dataClass: 'live' | 'cached'`, `fetchedAt`); `historicalTrend` is always `[]` (zero fabricated history); zero Instagram media file redistribution | `normalizeApifyProfileItem()` |
| **Audit Trail** | Every pilot attempt (blocked or executed) is recorded in PostgreSQL `audit_logs` without exposing secrets | `/api/admin/actions` |

### 2.2 Server-Side Lock Verification

When `PROVIDER_APIFY_ENABLED=false` or any of the `10` commercial governance checklist items remain unapproved:
- The Super Admin UI renders the Controlled Pilot Console in a **locked read-only state** displaying every active blocker (`missingGates`).
- Any direct POST to `/api/admin/actions` with `action: "apify_pilot_run"` is rejected server-side with **HTTP 403 (`PILOT_GATE_BLOCKED`)** and makes **zero** outbound network requests to Apify.

---

## 3. Regression Testing & Environment Verification (Task 5)

All checks were executed after final hardening edits on **30 November 2026**:

| Check | Command | Result | Exact Evidence |
| :--- | :--- | :--- | :--- |
| **TypeScript Typecheck** | `npm run typecheck` | **PASS (`0`)** | `tsc --noEmit` — `0` errors |
| **ESLint Static Analysis** | `npm run lint` | **PASS (`0`)** | `eslint .` — `0` errors, `0` warnings |
| **Automated Test Suite** | `npm test` | **PASS (`0`)** | **26/26 test files passed, 136/136 tests passed** (133 baseline preserved + 3 new Task 1–4 tests; `db-persistence.test.ts` 6/6 passed) |
| **Production Build** | `npm run build` | **PASS (`0`)** | Next.js `15.5.29` compiled in `6.4s`, **323/323** static/SSG/dynamic pages & API routes generated |
| **Dependency Audit (All)** | `npm audit --json` | **PASS (`0`)** | `info: 0, low: 0, moderate: 0, high: 0, critical: 0, total: 0` |
| **Dependency Audit (Prod)** | `npm audit --omit=dev --json` | **PASS (`0`)** | `info: 0, low: 0, moderate: 0, high: 0, critical: 0, total: 0` |
| **Hosted Production DB** | `npm run db:hosted:health` | **HEALTHY (`0`)** | Neon PostgreSQL `18.7`, restricted `viewora_app` role, `users: 1`, `plans: 5`, `featureFlags: 5` |
| **Local Development DB** | `npm run db:health` | **BLOCKED BY OS POLICY (`1`)** | See Section 3.2 below — Windows Smart App Control / WDAC (`error code 4551`) |

### 3.1 Security Bug Caught & Fixed During Regression Testing

While validating the new concurrency and budget-exhaustion tests, Vitest caught a subtle clamping defect in `computeEffectiveActorLimits()`: `estimatedCostUsd` had been clamped downward to `effectiveMaxCostPerRunUsd` (which shrinks to remaining daily budget), causing pre-flight budget checks (`remainingDailyBudgetUsd < estimatedCostUsd`) to compare a clamped cost against itself.

**Resolution:** `estimatedCostUsd` in [apify.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/providers/apify.ts) now always reflects the true expected cost of the requested `effectiveMaxResults` items, and `executeApprovedApifyActorRun()` additionally verifies `maxCostUsd < estimatedCostUsd`. Both the daily budget cap test and the concurrent in-flight reservation race test (`2` parallel requests against `$0.003` daily budget → `1` allowed, `1` immediately rejected with HTTP `429`) now pass deterministically.

### 3.2 Honest Local PostgreSQL `14.25` Diagnostic (No Security Downgrade)

- **Service State:** Windows service `postgresql-x64-14` (`postgres.exe`) is running and bound to `0.0.0.0:5432` and `[::]:5432`, with all local data files untouched.
- **Root Cause:** PostgreSQL server logs (`C:\Program Files\PostgreSQL\14\data\log\`) record `CreateProcess() call failed ... (error code 4551)` (`ERROR_SYSTEM_INTEGRITY_POLICY_VIOLATION`). Windows Smart App Control / Windows Defender Application Control (WDAC) blocks `postgres.exe` from spawning child backend worker processes on incoming local TCP connections.
- **Safety Posture:** In compliance with security policy, **no Windows security protections were weakened or disabled**. Production (Vercel + Neon PostgreSQL `18.7`) and hosted integration tests are completely unaffected. Local development on this workstation can either point to a signed PostgreSQL build approved by Windows policy or continue validating against the isolated hosted/test environment.

---

## 4. Genuine Remaining Blockers Before Controlled Pilot Execution

The Apify integration is **technically complete and security-hardened**, but **strictly locked** behind three explicit owner/legal gates:

1. **Legal Counsel Commercial Permissions Sign-Off (`0/10` Completed):**
   - Formal legal review and explicit Super Admin approval of all 10 governance items in `#apify-governance-checklist` (covering Instagram/Meta Terms of Service, Apify Terms, GDPR/CCPA lawful basis, commercial display/export rights, private account prohibition, and data retention).
   - **Never auto-approved by code.**
2. **Owner Authorization to Deploy Hardening Upgrades to Vercel Production:**
   - The live production deployment (`dpl_D3HppPrkcqPBGSEvN41CX25yvy68`) does **not** yet include today's Task 1–4 upgrades (PostgreSQL connection verification persistence in `public.system_settings`, strict 5-layer effective budget precedence + in-flight concurrency guard, upgraded Super Admin Apify panel, and locked Controlled Pilot Console).
   - **Separate owner authorization is required** to run `vercel deploy --prod --yes` (keeping `PROVIDER_APIFY_ENABLED=false`).
3. **Separate Owner Authorization to Enable Controlled Pilot:**
   - Only *after* Blocker #1 and Blocker #2 are complete, and only for a pre-approved list of `<= 5` owned/authorized public test handles, may the owner set `PROVIDER_APIFY_ENABLED=true` in Vercel Production and execute a single capped pilot run (`<= $0.10`, `<= 10` results) with explicit cost confirmation.

---

## 5. Complete Post-Connection Hardening Report Suite

1. [APIFY_LIVE_CONNECTION_VERIFICATION_REPORT.md](file:///c:/Users/Scorpio/Videos/Instagram/APIFY_LIVE_CONNECTION_VERIFICATION_REPORT.md) — PostgreSQL verification persistence (`public.system_settings`), zero raw token storage, audit logging, and cold-start survival.
2. [APIFY_EFFECTIVE_BUDGET_SECURITY_REPORT.md](file:///c:/Users/Scorpio/Videos/Instagram/APIFY_EFFECTIVE_BUDGET_SECURITY_REPORT.md) — Strict 5-layer lowest-applicable-limit precedence, configured vs. effective separation, and atomic in-flight concurrency reservation.
3. [APIFY_SUPER_ADMIN_IMPROVEMENTS_REPORT.md](file:///c:/Users/Scorpio/Videos/Instagram/APIFY_SUPER_ADMIN_IMPROVEMENTS_REPORT.md) — Super Admin Apify Control Panel upgrades, telemetry separation, Apify Console link, and checklist jump.
4. [APIFY_FINAL_PILOT_READINESS_REPORT.md](file:///c:/Users/Scorpio/Videos/Instagram/APIFY_FINAL_PILOT_READINESS_REPORT.md) — This report: Owner-only Controlled Pilot Console, full regression verification (`136/136` tests), local PG `14.25` diagnostic, and remaining blockers.

---

## 6. Recommended Next Owner Actions (In Strict Order)

1. **Review the 4 reports** above and verify that all effective spending limits (`$1/day`, `$4/month`, `$0.10/run`, `10 results/run`, constrained further by remaining `$4.73` platform allowance) match owner expectations.
2. **Authorize one controlled Vercel Production deployment** (keeping `PROVIDER_APIFY_ENABLED=false`) to ship PostgreSQL verification persistence, strict effective limits, the upgraded Super Admin panel, and the locked Controlled Pilot Console.
3. **Re-run `Verify Read-Only Connection ($0)`** after that deployment to persist the verified state in Neon PostgreSQL `public.system_settings` and confirm it survives reloads and serverless cold starts.
4. **Obtain legal counsel sign-off** on commercial Instagram public data usage and explicitly check off all `10/10` items in the Apify governance checklist before considering any Controlled Pilot activation.
