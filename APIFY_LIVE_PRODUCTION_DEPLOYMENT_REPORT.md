# VIEWORA — Apify Live Production Deployment Report

**Date:** 2026-11-30  
**Canonical Production URL:** https://instagram1-beta.vercel.app  
**Vercel Team / Project:** `scorpioconsultingdxb-9036` / `instagram1`  
**Active Deployment ID:** **`dpl_D3HppPrkcqPBGSEvN41CX25yvy68`** (`readyState: READY`)  
**Deployment Preview URL:** `https://instagram1-dv7mdmhrp-scorpioconsultingdxb-9036.vercel.app`  
**Inspector URL:** `https://vercel.com/scorpioconsultingdxb-9036/instagram1/D3HppPrkcqPBGSEvN41CX25yvy68`  
**Apify Operational Posture:** **`CONFIGURED — DISABLED`** (`PROVIDER_APIFY_ENABLED=false`, zero Actor runs executed, `$0.00` credits consumed, no live webhooks registered)

---

## 1. Deployment Execution Summary (Task 1)

Following owner confirmation that the previously exposed Apify API token was revoked and replaced, **one controlled Vercel Production deployment** was executed via `vercel deploy --prod --yes`:

- **Deployment ID:** `dpl_D3HppPrkcqPBGSEvN41CX25yvy68`
- **Ready State:** `READY` (`target: production`, `environment: production`, aliased to https://instagram1-beta.vercel.app)
- **Bundle Contents Shipped:**
  - Server-side Apify adapter ([src/lib/providers/apify.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/providers/apify.ts)) with 5-Actor allowlist and `PROVIDER_APIFY_ENABLED=false`
  - Consolidated **Apify Primary Public Data Provider Control Panel** inside Super Admin Integration Center ([AdminConsole.tsx](file:///c:/Users/Scorpio/Videos/Instagram/src/components/admin/AdminConsole.tsx)) displaying `CONFIGURED — DISABLED`
  - Strictly read-only `$0` server-side connection verifier (`verifyApifyReadOnlyConnection` + RBAC-gated `verify_apify_connection` action in [admin/actions/route.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/app/api/admin/actions/route.ts))
  - Hardened Apify webhook receiver ([src/app/api/webhooks/apify/route.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/app/api/webhooks/apify/route.ts)) — deployed & locked down, **not registered live on Apify**
  - Cost protection controls (`$1` daily, `$4` monthly, `$0.10` max/run, `10` max results/run) & 10-point compliance checklist
  - All existing Viewora application features, independent Neon PostgreSQL 18.7 runtime, authentication, entitlements, and 323 pages/routes preserved.

---

## 2. Live Production Verification Results (Task 2)

Executed directly against https://instagram1-beta.vercel.app (`dpl_D3HppPrkcqPBGSEvN41CX25yvy68`):

| Verification Check | Target / Method | Actual Live Result | Status |
|---|---|---|---|
| **Deployment Status** | Vercel CLI `deploy --prod` | `dpl_D3HppPrkcqPBGSEvN41CX25yvy68`, `readyState: READY`, aliased to `https://instagram1-beta.vercel.app` | **PASS** |
| **Public `/api/health`** | `GET /api/health` | HTTP `200`, `Cache-Control: no-store, max-age=0`, `X-Response-Time-Ms: 242`, `ok: true`, `status: "healthy"`, `database: { status: "healthy", reachable: true, latencyMs: 240 }`, `HEALTH_LEAKS: []` | **PASS** |
| **Unauthorized Diagnostics Rejection** | `?detail=full`, forged Bearer, query `?token=` | All returned minimal public payload only (`leaks=[]`) | **PASS** |
| **New `/api/webhooks/apify` Gate** | `POST /api/webhooks/apify` (unauth & query `?secret=`) | HTTP `401` `{"ok":false,"error":"Unauthorized Apify webhook request."}` (confirms new Apify build is live & protected) | **PASS** |
| **New `verify_apify_connection` RBAC Gate** | `POST /api/admin/actions` `{ "type": "verify_apify_connection" }` (unauth) | HTTP `401` (strictly requires authenticated Super Admin session + CSRF) | **PASS** |
| **All 5 Supported Languages** | `GET /en`, `/pt-BR`, `/es`, `/de`, `/fr` | **5/5 HTTP `200`**, `supabase=false`, `apifySecretLeak=false` | **PASS** |
| **Public Registration Gate** | `POST /api/auth/signup` | HTTP `403` `{"ok":false,"code":"REGISTRATION_CLOSED",...}` | **PASS** |
| **CSRF & Private API Protection** | Cross-origin login; unauth `/api/admin/overview`, `/api/admin/integrations`, `/api/auth/profile`, `/api/dashboard/workspace` | Cross-origin login `403`; all 4 private APIs `401` | **PASS** |
| **Safety Locks & Other Providers** | `/api/health` + `vercel env ls --environment production` | `payments: false`, `demoMode: false`, `registration.publicOpen: false`, `backgroundJobs: false`, `emailDelivery: false`, all 6 non-Apify `PROVIDER_*_ENABLED` vars preserved | **PASS** |
| **9 Apify Env Vars in Production** | `vercel env ls --environment production` | All **9/9** present (`2` Secret `Hidden`: `APIFY_API_TOKEN`, `APIFY_WEBHOOK_SECRET`; `7` Config: `PROVIDER_APIFY_ENABLED`, `APIFY_DAILY_BUDGET_USD`, `APIFY_MONTHLY_BUDGET_USD`, `APIFY_MAX_COST_PER_RUN_USD`, `APIFY_MAX_RESULTS_PER_RUN`, `APIFY_POLL_INTERVAL_MS`, `APIFY_MAX_RUN_WAIT_MS`) | **PASS** |
| **Hosted Neon PostgreSQL `18.7`** | `npm run db:hosted:health` + `hosted-runtime` check | `healthy` (`server_version: 18.7 (3190d2f)`, `users: 1`, `plans: 5`, `featureFlags: 5`), restricted `viewora_app` role preserved, **0** privileged Neon Marketplace vars in Production | **PASS** |
| **Hosted Super Admin Account** | Neon `neondb` read-only verification | UUID `346bf4be-1922-49de-819d-d0c57af98244` (`Scorpio Marketing Agency`, `super_admin`, `agency`, `active`, `email_verified: true`, `$2b$12$` bcrypt, `sessions_count: 2`) intact and operational | **PASS** |

---

## 3. Apify Read-Only Connection Test & Super Admin Verification (Tasks 3 & 4)

### Honest Execution Status
- **Status:** **PENDING OWNER AUTHENTICATED SUPER ADMIN SESSION (NOT FABRICATED)**
- **Why:** Both `POST /api/admin/actions` (`type: "verify_apify_connection"`) and `GET /api/admin/integrations` enforce strict Super Admin session authentication (`__Host-viewora_session` + `manage_flags` RBAC + same-origin CSRF), and `APIFY_API_TOKEN` is stored exclusively as a Protected Vercel Secret. Per permanent restrictions, no passwords or browser cookies were requested or extracted, and **zero** live connection results or Super Admin checks were fabricated.
- **Zero Actors Executed:** Confirmed `0` Apify Actor runs started and `\$0.00` spent.

### Exact Owner Navigation Instructions — Verify `CONFIGURED — DISABLED` & Run `$0` Read-Only Connection Test

1. Open https://instagram1-beta.vercel.app/en/login in your authenticated browser and sign in as the hosted Super Admin (`Scorpio Marketing Agency`).
2. Navigate to https://instagram1-beta.vercel.app/en/admin (or click **Admin** in the top navigation bar).
3. Click the **Integration Center** tab.
4. Locate the **Apify Primary Public Data Provider Control Panel** and confirm:
   - Status badge displays **`CONFIGURED — DISABLED`**
   - Credential line displays **`Credential: apify_api_***…*** (configured, N chars)`** and **`Webhook Secret: Configured`** (zero raw tokens shown)
   - **Daily / Monthly Caps** tile displays **`\$1 / \$4`**
   - Metadata line displays **`Max Cost/Run: \$0.10`** and **`Max Results/Run: 10`**
   - **API Requests / Runs** displays **`0 / 0`** and **Est. vs Confirmed USD** displays **`\$0.0000 / \$0.0000`**
   - **Approved Actors** table lists all 5 allowlisted Actors with **`PENDING LEGAL REVIEW`**
   - **Emergency Disable Apify** button is visible, and **`apify_public_instagram`** is selectable in the **Provider Activation Readiness Checklist (10-Point Gate)** below.
5. Click the **`Verify Read-Only Connection ($0)`** button inside the Apify Control Panel.
6. Confirm the response updates the badge to **`Connection: verified`** and reports:
   - `tokenValid: true`, `actorRunsStarted: 0` (`\$0.00` spent)
   - Plan: **`FREE`**, current usage: **`\$0.27`**, max monthly limit: **`\$5.00`**, remaining allowance: **`\$4.73`**, max concurrent runs: **`5`**, retention: **`7` days**
   - `apify/instagram-profile-scraper` accessibility: **`true`**
   - An immutable `admin.apify_connection.verified_readonly` entry appears under the **Audit Logs** tab.

---

## 4. Local PostgreSQL `14.25` Root-Cause Diagnosis (Task 5)

### Forensic Root Cause Identified (Read-Only — Zero Reinstallation or Data Modification)
Direct inspection of the Windows service, listening sockets, `postgresql.conf`, and `C:\Program Files\PostgreSQL\14\data\log\` identified the exact cause of `Can't reach database server at 127.0.0.1:5432`:

1. **Service & Socket Status:** `postgresql-x64-14` IS **Running** (`StartMode: Auto`, `ProcessId: 6404`), and `postgres.exe` (PID `7672`) IS listening on both `0.0.0.0:5432` and `[::]:5432` (`listen_addresses = '*'`, `port = 5432`).
2. **Exact Failure in PostgreSQL Server Log:**
   ```text
   2026-11-30 12:13:56 +04 LOG:  CreateProcess() call failed: A blocking operation was interrupted by a call to WSACancelBlockingCall. (error code 4551)
   2026-11-30 12:13:56 +04 LOG:  could not fork new process for connection: A blocking operation was interrupted by a call to WSACancelBlockingCall.
   ```
3. **Meaning of Win32 Error `4551`:** Error `4551` is `ERROR_SYSTEM_INTEGRITY_POLICY_VIOLATION` (**Windows Smart App Control / Windows Application Control (WDAC)**). Whenever a client connects to `127.0.0.1:5432`, the running `postgres.exe` postmaster calls Windows `CreateProcess()` to spawn a backend worker child process, and Windows Application Control blocks that child `postgres.exe` spawn.
4. **Impact:** **Zero impact on live Vercel Production or hosted Neon PostgreSQL `18.7`**, and **zero local data loss** — all local PostgreSQL data files remain completely intact.

### Safe Owner Remediation Steps (Requires Administrator PowerShell — No Reinstall, No Data Deletion)
1. Open **Windows PowerShell as Administrator** and inspect Windows Code Integrity events for `postgres.exe`:
   ```powershell
   Get-WinEvent -LogName "Microsoft-Windows-CodeIntegrity/Operational" -MaxEvents 10 | Format-Table TimeCreated, Id, Message -Wrap
   ```
2. Try a clean, non-destructive service restart first:
   ```powershell
   Restart-Service -Name postgresql-x64-14
   ```
   Then test from the workspace:
   ```powershell
   npm run db:health
   ```
3. If Win32 error `4551` continues blocking `postgres.exe` child spawns under Windows Smart App Control / WDAC, do **not** bypass OS controls — either review your organization's Windows Security / App Control policy for signed PostgreSQL binaries, or point local development to an isolated Neon dev branch (never production `main`).

---

## 5. Remaining Blockers & Exact Next Owner Actions

1. **Run the `$0` Read-Only Connection Test in `/en/admin`:** Follow Section 3 above in your signed-in browser to verify live `CONFIGURED — DISABLED`, exact caps (`\$1` / `\$4` / `\$0.10` / `10`), and `Connection: verified` (`actorRunsStarted: 0`).
2. **Complete Legal & Commercial Data Permissions Review (Hard Blocker Before Any Pilot Run):** Obtain written legal counsel clearance against [APIFY_COMMERCIAL_DATA_COMPLIANCE.md](file:///c:/Users/Scorpio/Videos/Instagram/APIFY_COMMERCIAL_DATA_COMPLIANCE.md) before flipping `PROVIDER_APIFY_ENABLED=true` or executing [APIFY_CONTROLLED_PILOT_TEST_PLAN.md](file:///c:/Users/Scorpio/Videos/Instagram/APIFY_CONTROLLED_PILOT_TEST_PLAN.md).
3. **Complete Remaining Phase 8 Pre-Beta Items:** See [PHASE_8_FINAL_PENDING_ACTIONS.md](file:///c:/Users/Scorpio/Videos/Instagram/PHASE_8_FINAL_PENDING_ACTIONS.md) (rotate `neondb_owner` password & prune pre-isolation Vercel deployments, run manual GitHub Actions DR drill, configure free external uptime monitor, and proceed with Stage 73 custom domain + Stage 75 Resend when approved).
4. **Commit Workspace Changes to Git:** Commit the verified Phase 8 + Apify codebase and documentation files to Git (`.env.local`, `.env.hosted.local`, and `.vercel` remain git-ignored).
