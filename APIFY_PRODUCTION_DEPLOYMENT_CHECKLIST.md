# VIEWORA — Apify Production Deployment Readiness Checklist

**Date:** 2026-11-30  
**Target Vercel Project:** `scorpioconsultingdxb-9036` / `instagram1`  
**Target Canonical Production URL:** https://instagram1-beta.vercel.app  
**Deployment Status:** **READY FOR OWNER AUTHORIZATION — NO DEPLOYMENT EXECUTED YET** (`PROVIDER_APIFY_ENABLED=false`)

---

## 1. What This Controlled Deployment Ships (Latest Application Build)

Unlike a simple redeploy of the prior live bundle (`dpl_4kCzhJk5xJJNboSSo52BMiZyjEer`), this deployment packages the newly built and verified Apify infrastructure while keeping Apify strictly disabled:

| File / Module | Purpose Included in Build |
|---|---|
| [src/lib/env.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/env.ts) | Server-side schema for all 9 Apify env vars (`PROVIDER_APIFY_ENABLED` defaults `'false'`). |
| [src/lib/providers/apify.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/providers/apify.ts) | Server-side Apify adapter, 5-Actor allowlist, `maxTotalChargeUsd`/`maxItems` caps, `$0` read-only `verifyApifyReadOnlyConnection()`, `CONFIGURED — DISABLED` badge state, timing-safe webhook verification, and Super Admin snapshot. |
| [src/lib/providers/registry.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/providers/registry.ts) | Registers `ApifyPublicInstagramProvider` (strictly inactive while `PROVIDER_APIFY_ENABLED=false`). |
| [src/lib/integrations/catalog.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/integrations/catalog.ts), [ssrf.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/integrations/ssrf.ts), [credentials.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/integrations/credentials.ts), [router.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/integrations/router.ts) | Registers `apify_public_instagram`, locks SSRF host allowlist to `api.apify.com`, scrubs `apify_api_*` tokens from logs, and locks commercial redistribution/export/AI flags `false`. |
| [src/app/api/webhooks/apify/route.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/app/api/webhooks/apify/route.ts) | Hardened Apify webhook receiver (256 KB cap, header-only timing-safe auth, 5-min drift guard, PostgreSQL replay dedupe — **not registered live on Apify yet**). |
| [src/app/api/admin/integrations/route.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/app/api/admin/integrations/route.ts), [admin/overview/route.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/app/api/admin/overview/route.ts), [admin/actions/route.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/app/api/admin/actions/route.ts) | Exposes `apifyManagement` snapshot, durable kill switch scope, 10-point approval checklist, and RBAC-protected `$0` `verify_apify_connection` action. |
| [src/components/admin/AdminConsole.tsx](file:///c:/Users/Scorpio/Videos/Instagram/src/components/admin/AdminConsole.tsx) | Renders consolidated **Apify Primary Public Data Provider Control Panel** displaying **`CONFIGURED — DISABLED`**, masked credential readiness, connection verification status + `$0` verify button, spending limits, runs/results/failures, estimated vs. confirmed cost, approved Actors table, and emergency disable button. |

---

## 2. Task 6 Regression & Secret-Exclusion Verification Evidence

| Check | Command / Target | Result | Measured Evidence |
|---|---|---|---|
| **TypeScript Typecheck** | `npm run typecheck` | **PASS** | `tsc --noEmit` — `0` errors |
| **ESLint** | `npm run lint` | **PASS** | `eslint .` — `0` errors, `0` warnings |
| **Automated Tests** | `npm test` | **PASS** | **26/26 test files**, **133/133 tests passed** (`9.24s`; all 131 baseline tests preserved + 2 new tests for `$0` read-only verifier & `/api/webhooks/apify`) |
| **Production Build** | `npm run build` | **PASS** | Next.js `15.5.29` compiled in `9.8s`, **323/323 pages/routes** built cleanly (including `/api/webhooks/apify`) |
| **Dependency Security Audits** | `npm audit` & `npm audit --omit=dev` | **PASS** | `0` vulnerabilities (all & production-only) |
| **Hosted Neon PG `18.7`** | `npm run db:hosted:health` | **PASS** | `healthy`, `users: 1`, `plans: 5`, `featureFlags: 5` |
| **Local PostgreSQL `14.25`** | `npm run db:health` | **NEEDS LOCAL SERVICE CHECK** | Windows service `postgresql-x64-14` reports `Running`, but `127.0.0.1:5432` returned connection refused (`Can't reach database server at 127.0.0.1:5432`). Local DB files untouched. See Section 3 below for safe local restart steps. |
| **Vercel Production Env** | `vercel env ls --environment production` | **PASS** | All **9** Apify vars present (`2` Secret + `7` Config); `VIEWORA_DATABASE_URL` & `AUTH_SECRET` preserved; **0** privileged Neon Marketplace vars; all other external providers & payments `false`. |
| **Secret File Exclusions** | `.gitignore` + `.vercelignore` | **PASS** | `.env`, `.env.*`, `.env.local`, `.env.hosted.local`, `.vercel`, backups, screenshots, `*.zip`, `*.dump` strictly excluded from both Git and Vercel upload bundles. |

---

## 3. Local PostgreSQL `14.25` Diagnostic & Safe Restart Instructions (Windows)

The Windows service `postgresql-x64-14` reports status `Running` (`Automatic`), yet TCP `127.0.0.1:5432` is currently unreachable (which does **not** affect Vercel Production or Neon PostgreSQL 18.7). To restore local PostgreSQL cleanly without modifying any data:

1. Open an **Administrator PowerShell** window.
2. Check whether PostgreSQL is listening on port `5432` and inspect recent startup logs:
   ```powershell
   netstat -ano | Select-String ":5432"
   Get-EventLog -LogName Application -Source postgresql* -Newest 10 | Format-Table TimeGenerated, EntryType, Message -Wrap
   ```
3. Safely restart the Windows service (non-destructive):
   ```powershell
   Restart-Service -Name postgresql-x64-14
   ```
4. Re-verify local health from the workspace:
   ```powershell
   npm run db:health
   ```

---

## 4. Pre-Deployment Owner Authorization Gate

Before authorizing execution of `vercel deploy --prod --yes`, please confirm:

- [ ] **1. Previously Exposed Token Revoked:** Confirmed that any previously exposed Apify API token was permanently revoked in Apify Console and replaced with the fresh `APIFY_API_TOKEN` Secret in Vercel Production.
- [ ] **2. Safety Flags Remain Locked:** Confirmed `PROVIDER_APIFY_ENABLED=false`, `PAYMENTS_ENABLED=false`, `PUBLIC_REGISTRATION_ENABLED=false`, `DEMO_MODE_ENABLED=false`, and all other external providers remain `false`.
- [ ] **3. Deployment Authorization:** Explicit owner instruction to execute **one controlled Vercel Production deployment** of this verified build to https://instagram1-beta.vercel.app.

---

## 5. Post-Deployment Verification Steps (After Owner Authorizes Deploy)

1. Verify deployment reaches `readyState: READY` and aliases to https://instagram1-beta.vercel.app.
2. Verify `GET https://instagram1-beta.vercel.app/api/health` returns HTTP `200`, `Cache-Control: no-store`, `ok: true`, `status: "healthy"`, `PUBLIC_HEALTH_LEAKS: []`.
3. Verify unauthenticated `POST https://instagram1-beta.vercel.app/api/webhooks/apify` returns HTTP `401`.
4. Sign in to https://instagram1-beta.vercel.app/en/admin → **Integration Center**:
   - Confirm Apify Control Panel displays **`CONFIGURED — DISABLED`**, Daily/Monthly caps **`\$1 / \$4`**, Max Cost/Run **`\$0.10`**, Max Results/Run **`10`**, and masked credential status.
   - Click **Verify Read-Only Connection (`\$0`)** to validate live Apify Bearer auth, `FREE` plan (`\$0.27` / `\$5.00`), and `apify/instagram-profile-scraper` accessibility with **`0` Actor runs** and **`\$0.00`** spent.
5. Keep `PROVIDER_APIFY_ENABLED=false` until commercial data compliance and separate pilot authorization are completed.
