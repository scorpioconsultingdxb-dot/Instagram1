# VIEWORA — APIFY PILOT SECURITY ACCEPTANCE REPORT

**Date:** 30 November 2026  
**Target Production Deployment:** `dpl_AN9q4XjzSs2v7vyWB9XRfKAV8REr` (`https://instagram1-beta.vercel.app`)  
**Controlled Pilot Status:** **STRICTLY LOCKED / DISABLED**  
**Commercial Governance Approvals Checked:** `0 / 10` (Zero auto-selected)

---

## 1. Multi-Gate Authorization Architecture

Controlled Pilot execution for `apify/instagram-profile-scraper` (`POST /api/admin/actions` with `type: "apify_pilot_run"`) is protected by **six independent server-side gates** evaluated in [apify.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/providers/apify.ts) (`evaluateApifyPilotGate()`) and [actions/route.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/app/api/admin/actions/route.ts):

1. **CSRF & Authentication Gate (`HTTP 401` / `403`):**
   - Cross-origin requests rejected (`403`).
   - Unauthenticated requests rejected (`401 Authentication required.`).
   - Any authenticated role other than `super_admin` rejected (`403`).
2. **Provider Activation Flag Gate (`PROVIDER_APIFY_ENABLED`):**
   - Currently `false` in Vercel Production. Pilot is refused immediately (`HTTP 403 PILOT_GATE_BLOCKED`).
3. **Separate Owner Pilot Authorization Gate (`APIFY_CONTROLLED_PILOT_AUTHORIZED`):**
   - Added explicitly in [env.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/env.ts) (defaults strictly to `'false'`, absent from Vercel Production).
   - **Crucial Invariant:** Completing all `10/10` commercial governance checklist items **alone CANNOT unlock pilot execution** — separate server-side owner authorization (`APIFY_CONTROLLED_PILOT_AUTHORIZED=true`) is independently required.
4. **Commercial Governance Checklist Gate (`10 / 10` Required):**
   - Persisted in Neon PostgreSQL `system_settings` (`provider_activation_approvals_v1`).
   - Live Neon DB verification confirms **`0 / 10`** checkboxes selected. No code path ever auto-selects any compliance checkbox.
5. **Hard Pilot Scope & Cost Confirmation Gate:**
   - Hardcoded Actor: `apify/instagram-profile-scraper` ONLY.
   - `1..5` explicitly provided public handles.
   - `<= 10` results/run (`min(10, effectiveLimits.maxResultsPerRun)`).
   - `<= $0.10`/run (`min(0.10, effectiveLimits.maxCostPerRunUsd)`).
   - Explicit `costConfirmed: true` required.
   - Emergency kill switch (Global or Apify) must be inactive.
6. **Immutable Audit Logging of Blocked & Executed Attempts:**
   - Blocked Super Admin attempts record `admin.apify_pilot.blocked` in `audit_logs` before returning `HTTP 403 PILOT_GATE_BLOCKED`.

---

## 2. Live & Automated Acceptance Test Results

| Test Case | Environment | Observed HTTP / Return | Status |
| :--- | :--- | :--- | :---: |
| Unauthenticated `POST /api/admin/actions` (`apify_pilot_run`) | **Live Production** (`https://instagram1-beta.vercel.app`) | **HTTP `401`** (`{"ok":false,"error":"Authentication required."}`) | **PASS** |
| Unauthenticated `GET /api/admin/integrations` | **Live Production** | **HTTP `401`** (`{"ok":false,"error":"Authentication required."}`) | **PASS** |
| Live Neon DB Governance Checklist Count | **Live Neon PG 18.7 (`viewora_app`)** | `apifyApprovalsCompletedCount: 0` (zero auto-selected) | **PASS** |
| Live Neon DB API Spend Check | **Live Neon PG 18.7 (`viewora_app`)** | `apiSpendRowCount: 0`, `apiSpendTotalUsd: 0` | **PASS** |
| All 10/10 Governance Checks Approved + `PROVIDER_APIFY_ENABLED=true` WITHOUT `APIFY_CONTROLLED_PILOT_AUTHORIZED=true` | Automated Regression ([apify.test.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/providers/apify.test.ts)) | `allowed: false`, `separateOwnerPilotAuthorized: false`, missing gate explicitly cites `APIFY_CONTROLLED_PILOT_AUTHORIZED` | **PASS** |
| Non-`super_admin` (`analyst`), `> 5` handles, `> 10` results, `> $0.10`, or `costConfirmed: false` | Automated Regression ([apify.test.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/providers/apify.test.ts)) | `allowed: false` with all 5 violations flagged | **PASS** |
| Private Instagram Account Refusal | Automated Regression ([apify.test.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/providers/apify.test.ts)) | Immediately refused (`availability: 'private_account'`, `data: null`, zero fabricated metrics) | **PASS** |
| Unapproved Actor Outside Allowlist | Automated Regression ([apify.test.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/providers/apify.test.ts)) | Rejected (`HTTP 403`, zero outbound fetch calls) | **PASS** |

---

## 3. Genuine Remaining Blockers Before Any Controlled Pilot Run

1. **Owner Read-Only Connection Persistence:** Owner executes `Verify Read-Only Connection ($0)` once in the live Super Admin Console to persist the verified baseline in Neon PostgreSQL.
2. **Legal Counsel Sign-Off (`0/10` → `10/10`):** Written legal determination permitting commercial public Instagram profile collection, caching, display, and export under Meta/Instagram Terms, Apify Terms, and applicable privacy law.
3. **Separate Owner Pilot Authorization:** Explicit owner decision to set `PROVIDER_APIFY_ENABLED=true` AND `APIFY_CONTROLLED_PILOT_AUTHORIZED=true` in Vercel Production solely for `<= 5` pre-authorized public test handles.
