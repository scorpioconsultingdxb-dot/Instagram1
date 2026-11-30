# VIEWORA — Apify Controlled Pilot Test Plan (Future — Not Executed Yet)

**Date:** 2026-11-30  
**Pilot Status:** **BLOCKED — DO NOT EXECUTE UNTIL COMMERCIAL COMPLIANCE SIGN-OFF & EXPLICIT OWNER AUTHORIZATION**  
**Approved Pilot Actor (Sole Actor):** `apify/instagram-profile-scraper` (`apify~instagram-profile-scraper`)

---

## 1. Hard Pre-Conditions Before Any Pilot Run Is Permitted

Zero Actor runs may be executed until **all 6 gates** below are formally cleared:

- [ ] **Gate 1 — Commercial Data & Legal Sign-Off:** Qualified legal counsel clears [APIFY_COMMERCIAL_DATA_COMPLIANCE.md](file:///c:/Users/Scorpio/Videos/Instagram/APIFY_COMMERCIAL_DATA_COMPLIANCE.md) (Meta/Instagram Terms, Apify Terms & DPA, GDPR/LGPD LIA, copyright metadata-only boundary, and Meta App Review strategy).
- [ ] **Gate 2 — Token Hygiene Confirmed:** Owner confirms any previously exposed Apify API token was revoked and replaced.
- [ ] **Gate 3 — Read-Only Connection Verified (`\$0`):** Super Admin **Verify Read-Only Connection (`\$0`)** passes on live Production confirming `FREE` plan, `\$4.73` remaining allowance, and `apify/instagram-profile-scraper` accessibility.
- [ ] **Gate 4 — Actor `minimalMaxTotalChargeUsd` Checked:** Inspect `GET /v2/acts/apify~instagram-profile-scraper` pricing metadata to verify whether Apify accepts `maxTotalChargeUsd=0.10` without rejecting or raising the minimum charge floor.
- [ ] **Gate 5 — 10-Point Super Admin Governance Checklist:** All 10 approval checkboxes recorded for `apify_public_instagram` in `/en/admin` → Integration Center.
- [ ] **Gate 6 — Explicit Owner Pilot Authorization:** Written owner sign-off to temporarily enable `PROVIDER_APIFY_ENABLED=true` strictly for the isolated Super Admin pilot window (public registration remains closed; zero public customer access).

---

## 2. Strict Pilot Guardrails & Limits

| Parameter | Enforced Limit |
|---|---|
| **Allowed Actor** | `apify/instagram-profile-scraper` **ONLY** |
| **Maximum Test Profiles** | **`<= 5` owner-authorized public profiles** (e.g., owner's own public business/creator accounts or explicitly consented test accounts) |
| **Maximum Results Per Run** | **`<= 10`** (`APIFY_MAX_RESULTS_PER_RUN=10`; profile scraper requests `maxItems=1` per handle) |
| **Maximum Proposed Cost Per Run** | **`\$0.10`** (`APIFY_MAX_COST_PER_RUN_USD=0.10`, passed as `maxTotalChargeUsd=0.1`) |
| **Daily / Monthly Budget Caps** | **`\$1.00` daily / `\$4.00` monthly** (inside `\$4.73` remaining free allowance and `\$5.00` Apify platform ceiling) |
| **Expected Total Pilot Cost (5 Profiles)** | **`~\$0.013` – `\$0.05`** total (`5` lookups × `~\$0.0026` each) |
| **Private Accounts** | **STRICTLY PROHIBITED** (1 additional test with a known private test handle only to verify `private_account` refusal returns `data: null`) |
| **Public Customer Access** | **NONE** (`PUBLIC_REGISTRATION_ENABLED=false`, pilot restricted strictly to authenticated Super Admin session) |
| **Historical Analytics** | **ZERO FABRICATION** — `historicalTrend` MUST remain empty `[]` on initial observation and only add points on subsequent recorded observations |

---

## 3. Step-by-Step Controlled Pilot Test Matrix

| Test # | Scenario | Expected Verified Behavior | Pass Criteria |
|---|---|---|---|
| **PT-01** | Single authorized public profile lookup (`@owner_test_1`) | Async run starts (`maxItems=1`, `maxTotalChargeUsd=0.1`), polls to `SUCCEEDED`, fetches dataset, validates Zod schema, returns `availability: 'available'`, `dataClass: 'live'`, `historicalTrend: []` | Valid normalized profile, confirmed `usageTotalUsd <= \$0.10`, zero fabricated reach/demographics/history |
| **PT-02** | Repeat lookup of `@owner_test_1` within 30-min TTL | Served directly from Viewora cache (`dataClass: 'cached'`); **0** new Apify Actor runs started; `\$0.00` incremental cost | Cache hit counter increments; Apify run count unchanged |
| **PT-03** | Concurrent duplicate lookup of `@owner_test_2` (2 parallel requests) | In-flight coalescing executes exactly **1** Apify Actor run | Single `runId` charged; no double billing |
| **PT-04** | Remaining authorized public profiles (`@owner_test_3`..`5`) | Normalizes bio, counts, verified/business flags, and latest public posts (`<= 10` cap); verifies Bio Analyzer, Engagement Calculator, Profile Analyzer, and Research Pro save/reload persistence | All 5 profiles persist cleanly in Neon PostgreSQL under `viewora_app` RLS |
| **PT-05** | Private account guardrail check | `item.private === true` immediately returns `availability: 'private_account'`, `data: null`; Stories endpoint returns `storiesSupported: false` | Zero private media/data returned or stored |
| **PT-06** | Cost & Invoice Reconciliation | Compare Super Admin panel **Confirmed `usageTotalUsd`** against Apify Console → Billing → Usage breakdown | Variance `<= 5%`; total spend `<< \$1.00` daily cap |
| **PT-07** | Emergency Kill Switch Drill | Click **Emergency Disable Apify** in Super Admin Console; attempt another lookup | Lookup immediately blocked (`kill switch active`) with **0** Apify API requests |
| **PT-08** | Post-Pilot Safe Shutdown | Set `PROVIDER_APIFY_ENABLED=false` in Vercel Production (if pilot is time-boxed) and archive pilot report | Provider returns to **`CONFIGURED — DISABLED`** |

---

## 4. Abort Triggers (Immediate Emergency Halt)

Immediately trigger **Emergency Disable Apify** in `/en/admin` if ANY of the following occur:
1. Any single run's `usageTotalUsd` exceeds `\$0.10` or total pilot spend exceeds `\$0.50`.
2. Any private account data is returned instead of `private_account` refusal.
3. Any raw token, secret, or unredacted credential appears in logs or UI.
4. Any unexpected `401`/`403`/rate-limit loop or Actor timeout spike occurs.
