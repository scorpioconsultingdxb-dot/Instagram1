# VIEWORA — Apify Cost Optimization & Unit Economics Analysis

**Date:** 2026-11-30  
**Status:** Modeling & Cost Controls Implemented (Zero live Apify spend incurred; no subscription purchased).

---

## 1. Apify Pricing Mechanics (Platform Tier + Pay-Per-Result)

Apify combines a monthly prepaid platform plan (which converts into usage credits and unlocks lower per-result rates + higher concurrency) with pay-per-result Actor charges:

| Apify Plan | Monthly Commitment | Included Usage Credits | Max Concurrent Runs | Indicative Blended Cost / 1,000 Profile Results | Indicative Blended Cost / 1,000 Reel Results | Indicative Blended Cost / 1,000 Hashtag Results |
|---|---|---|---|---|---|---|
| **Free** | `\$0 / mo` | `\$5 / mo` (no rollover) | Low (dev/eval only) | `~\$2.60` | `~\$1.00` | `~\$2.70` |
| **Starter** | `\$19 / mo` (`~\$17` annual) | `\$19 / mo` | `32` | `~\$2.20` | `~\$0.85` | `~\$2.30` |
| **Scale** | `\$199 / mo` (`~\$179` annual) | `\$199 / mo` | `128` | `~\$1.85` | `~\$0.65` | `~\$1.90` |
| **Business** | `\$999 / mo` (`~\$899` annual) | `\$999 / mo` | `256` | `~\$1.60` | `~\$0.50` | `~\$1.50` |

*Note: Exact Actor rates fluctuate over time; always reconcile against live `usageTotalUsd` returned by `/v2/actor-runs/{runId}` and monthly Apify invoices.*

---

## 2. Implemented Viewora Cost-Control Layers (Task 4)

Every control below is implemented or reused inside Viewora's existing integration architecture:

| Control | Implementation | Protection Provided |
|---|---|---|
| **Daily & Monthly USD Spending Limits** | `APIFY_DAILY_BUDGET_USD` (default `\$5`) & `APIFY_MONTHLY_BUDGET_USD` (default `\$100`) + global `API_DAILY_COST_CAP_USD` / `API_MONTHLY_COST_CAP_USD` | Hard-blocks new runs (`HTTP 429`) before any Apify API call if budget would be exceeded. |
| **Maximum Cost Per Actor Run** | `APIFY_MAX_COST_PER_RUN_USD` (default `\$0.50`, clamped per Actor to `\$0.25–\$0.30`) passed natively as `?maxTotalChargeUsd=` to Apify REST API v2 | Apify itself aborts any runaway Actor run at the exact dollar cap. |
| **Maximum Result Limits** | `APIFY_MAX_RESULTS_PER_RUN` (default `50`, clamped per Actor: Profile `1`, Reels `12–50`, Hashtag `20–50`) passed natively as `?maxItems=` | Prevents unbounded dataset extraction and surprise bills. |
| **Membership-Based Search Quotas** | Existing `src/lib/entitlements/` (`Free`, `Starter`, `Premium`, `Pro`, `Agency` monthly search & tracked-profile quotas) | Bounds per-customer demand tightly to plan revenue. |
| **Duplicate Request Prevention** | `ExternalApiGateway.inflight` map + SHA-256 `Idempotency-Key` header | Concurrent identical handle lookups coalesce into **1** single Apify run. |
| **Permitted Caching** | Server-side TTL cache (`1800s` default = 30 min; extensible to 6–24h in Redis/PostgreSQL per compliance policy) | Eliminates repeat charges for popular handles (`50–75%` expected cache hit rate at scale). |
| **Tenant Isolation** | Cache key includes `tenantScope` (`actor:<slug>:<tenantScope>:<hash>`) + PostgreSQL RLS (`viewora_app` `NOBYPASSRLS`) | Prevents cross-tenant private workspace data leakage while allowing explicit public-lookup caching only where permitted. |
| **Cost Reservation & Settlement** | `reserveDistributedApiBudget()` before run + `reconcileApiSpendReservation()` settling actual `data.usageTotalUsd` after run (and refunding failed runs) | Atomic multi-instance budget enforcement with fixed-precision integer micro-USD math (`toMicroUsd`). |
| **Provider Invoice Reconciliation** | Super Admin panel tracks **Estimated USD** vs **Confirmed `usageTotalUsd`** side by side | Enables weekly reconciliation against Apify Console billing invoices; alerts if variance exceeds `> 10%`. |
| **Emergency Kill Switches** | Global + `apify_public_instagram` durable PostgreSQL kill switch (`toggle_api_kill_switch`) + `PROVIDER_APIFY_ENABLED=false` | Instant one-click shutdown in Super Admin Console without waiting for code changes. |

---

## 3. Customer Scale Cost Scenarios (100 / 1,000 / 10,000 Customers)

### Modeling Assumptions (Conservative Typical Usage Mix)
- **Active customer blend:** 55% Free / low-activity, 25% Starter, 12% Premium, 6% Pro, 2% Agency.
- **Average billable actions per active customer / month (before caching):**
  - `25` public profile lookups (`1` item each via `instagram-profile-scraper`)
  - `4` Reels refreshes (`12` items each = `48` items via `instagram-reel-scraper`)
  - `2` Hashtag searches (`20` items each = `40` items via `instagram-hashtag-scraper`)
- **Per-customer gross uncached Apify items / month:** `25` profile items + `48` reel items + `40` hashtag items.
- **Cache hit rate (30-min to 12-hour TTL + deduplication):**
  - 100 customers: `35%` cache hit rate (65% cache-miss billable)
  - 1,000 customers: `55%` cache hit rate (45% cache-miss billable — overlapping popular brands/creators)
  - 10,000 customers: `70%` cache hit rate (30% cache-miss billable — high overlap across agencies/creators)

### Scenario Comparison Table

| Metric | **100 Customers** (Closed Beta / Pilot) | **1,000 Customers** (Early Commercial) | **10,000 Customers** (Growth Scale) |
|---|---|---|---|
| **Recommended Apify Plan** | **Starter** (`\$19 / mo`) | **Scale** (`\$199 / mo`) | **Business** (`\$999 / mo`) |
| **Gross Profile Lookups / mo** | `2,500` | `25,000` | `250,000` |
| **Gross Reel Items / mo** | `4,800` | `48,000` | `480,000` |
| **Gross Hashtag Items / mo** | `4,000` | `40,000` | `400,000` |
| **Assumed Cache Hit Rate** | `35%` | `55%` | `70%` |
| **Net Billable Profile Items / mo** | `1,625` (`~\$3.58`) | `11,250` (`~\$20.81`) | `75,000` (`~\$120.00`) |
| **Net Billable Reel Items / mo** | `3,120` (`~\$2.65`) | `21,600` (`~\$14.04`) | `144,000` (`~\$72.00`) |
| **Net Billable Hashtag Items / mo** | `2,600` (`~\$5.98`) | `18,000` (`~\$34.20`) | `120,000` (`~\$180.00`) |
| **Estimated Net Apify Usage Cost** | **`~\$12.21 / mo`** | **`~\$69.05 / mo`** | **`~\$372.00 / mo`** |
| **Total Monthly Apify Bill (incl. Plan Minimum)** | **`\$19.00 / mo`** *(covered by `\$19` credit)* | **`\$199.00 / mo`** *(covered by `\$199` credit; or Starter + overage `~\$69`)* | **`~\$372–\$999 / mo`** *(Scale `\$199` + overage `~\$410` ≈ `\$410/mo` vs Business `\$999` for 256 concurrency)* |
| **Worst-Case Uncached Spike (0% Cache)** | `~\$18.78 / mo` | `~\$153.45 / mo` | `~\$1,240.00 / mo` |
| **Recommended Viewora Monthly Cap** | `APIFY_MONTHLY_BUDGET_USD=25` | `APIFY_MONTHLY_BUDGET_USD=150` | `APIFY_MONTHLY_BUDGET_USD=800` |
| **Recommended Viewora Daily Cap** | `APIFY_DAILY_BUDGET_USD=3` | `APIFY_DAILY_BUDGET_USD=15` | `APIFY_DAILY_BUDGET_USD=50` |
| **Effective Apify Cost per Customer / mo** | `\$0.19` | `\$0.07 – \$0.20` | `\$0.04 – \$0.10` |

### Key Cost Optimization Takeaways
1. **Hashtag Research dominates per-search cost** (`20` items × `\$0.0023` = `~\$0.046/search` vs `~\$0.0022` for a profile lookup). Gate Hashtag Research to paid tiers (`Starter+`) or strict daily Free quotas (`2/day`) and enforce a `6–12 hour` shared public cache TTL.
2. **Never run `apify/instagram-comment-scraper` on standard plans** — a single viral post with 500 comments costs `~\$1.30`, wiping out a month of margin on one click.
3. **Require Redis / PostgreSQL cross-instance cache before `> 500` active users** — serverless in-memory cache resets across cold starts; durable shared caching is essential to sustain `>= 55%` hit rates on Vercel.
4. **Always pair Apify platform spending limits with Viewora caps** — configure both Apify Console's hard account Usage Limit AND Viewora's `APIFY_DAILY_BUDGET_USD` / `APIFY_MONTHLY_BUDGET_USD` / `APIFY_MAX_COST_PER_RUN_USD`.
