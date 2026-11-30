# VIEWORA — Apify Effective Budget & Concurrency Security Report

**Date:** 2026-11-30  
**Scope:** Task 2 — Strict Lowest-Applicable-Limit Precedence, Configured vs. Effective Separation, Atomic Concurrency Reservation & Budget Exhaustion Protection.

---

## 1. Defect Identified on Live Panel & Resolution

On the live Super Admin Actor table, individual Actors displayed their static Actor ceiling (`20–50 results / $0.25–$0.30`) even though Vercel Production configured tighter application ceilings (`10 results / $0.10 per run`). This created visual ambiguity about which limit would actually govern execution.

### Completed Resolution: Strict Lowest-Applicable-Limit Precedence

Implemented `computeEffectiveApifyLimits()` and `computeEffectiveActorLimits()` in [src/lib/providers/apify.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/providers/apify.ts) enforcing the **strict mathematical minimum** across all five layers:

| Precedence Layer | Source Variables / Values | Example Under Current Production Config |
|---|---|---|
| **1. Global Application Budget** | `API_DAILY_COST_CAP_USD`, `API_MONTHLY_COST_CAP_USD` | `\$15.00 / day`, `\$200.00 / mo` |
| **2. Provider Apify Budget** | `APIFY_DAILY_BUDGET_USD`, `APIFY_MONTHLY_BUDGET_USD`, `APIFY_MAX_COST_PER_RUN_USD`, `APIFY_MAX_RESULTS_PER_RUN` | **`\$1.00 / day`**, **`\$4.00 / mo`**, **`\$0.10 / run`**, **`10 results / run`** |
| **3. Actor Ceiling** | `APIFY_APPROVED_ACTORS[id].hardMaxCostPerRunUsd` & `hardMaxResults` | `\$0.25–\$0.30 / run`, `20–50 results / run` |
| **4. Membership Entitlement** | Optional `membershipMaxResults` & `membershipRemainingBudgetUsd` | Plan-bound per-workspace quota |
| **5. Remaining Available Allowance** | Verified `remainingAllowanceUsd` from Apify `/v2/users/me/limits` AND remaining daily/monthly budget after spend + in-flight reservations | `\$4.73` platform remaining (binds automatically if platform drops below `\$4.00`, `\$1.00`, or `\$0.10`!) |

### Resulting Effective Limits Enforced on Every Actor (Under Owner Config)

| Registered Actor | Configured Actor Cap | Effective Enforced Cap (Displayed Separately) | Binding Constraint |
|---|---|---|---|
| `apify/instagram-profile-scraper` | `20 items / \$0.25` | **`10 items / \$0.10`** | `APIFY_MAX_RESULTS_PER_RUN` & `APIFY_MAX_COST_PER_RUN_USD` |
| `apify/instagram-reel-scraper` | `50 items / \$0.25` | **`10 items / \$0.10`** | `APIFY_MAX_RESULTS_PER_RUN` & `APIFY_MAX_COST_PER_RUN_USD` |
| `apify/instagram-hashtag-scraper` | `50 items / \$0.30` | **`10 items / \$0.10`** | `APIFY_MAX_RESULTS_PER_RUN` & `APIFY_MAX_COST_PER_RUN_USD` |
| `apify/instagram-post-scraper` | `50 items / \$0.25` | **`10 items / \$0.10`** | `APIFY_MAX_RESULTS_PER_RUN` & `APIFY_MAX_COST_PER_RUN_USD` |
| `apify/instagram-search-scraper` | `30 items / \$0.25` | **`10 items / \$0.10`** | `APIFY_MAX_RESULTS_PER_RUN` & `APIFY_MAX_COST_PER_RUN_USD` |

---

## 2. Atomic Concurrency & Budget Exhaustion Protection

- **Synchronous In-Flight Reservation:** Inside `executeApprovedApifyActorRun()`, before awaiting any async network I/O, `estimatedCostUsd` is synchronously added to `metrics.inFlightReservedUsd` (and deterministically released in `finally`).
- **Prevents Race Conditions:** When two distinct handle lookups fire concurrently against a remaining daily budget of `\$0.003` (sufficient for 1 lookup at `~\$0.0026`, insufficient for 2), the first request reserves `\$0.0026` immediately, reducing `remainingDailyBudgetUsd` to `\$0.0004`, so the second concurrent request is immediately rejected with **HTTP `429`** before touching `api.apify.com`.
- **Cross-Instance Atomic Backing:** Combined with PostgreSQL `reserveDistributedApiBudget()` + `reconcileApiSpendReservation()` (fixed-precision micro-USD arithmetic settling confirmed `usageTotalUsd` and refunding failed runs).
- **Non-Invoice Disclosure:** Estimated USD and confirmed `usageTotalUsd` are tracked separately and explicitly labeled *"Not confirmed invoice"*.

---

## 3. Automated Contract & Security Tests Added ([apify.test.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/providers/apify.test.ts))

1. **5-Layer Precedence Verification Test:** Asserts that when `remainingAllowanceUsd = \$0.05`, `API_DAILY_COST_CAP_USD = \$0.50`, `APIFY_DAILY_BUDGET_USD = \$1.00`, and `membershipMaxResults = 4`, effective daily/monthly/per-run caps clamp strictly to `\$0.05` and effective results clamp strictly to `4`, while configured limits remain displayed separately.
2. **Concurrent Budget Exhaustion Race Test:** Fires 2 parallel uncached profile runs against a `\$0.003` daily cap and asserts exactly **1** succeeds and **1** is rejected with HTTP `429` before network execution.
3. **All-Actor Effective Cap Assertion:** Verifies every single Actor in `getApifyAdminSnapshot().approvedActors` satisfies `effectiveMaxResults <= 10` and `effectiveMaxCostPerRunUsd <= 0.10`.
