# VIEWORA — APIFY DISTRIBUTED BUDGET VERIFICATION REPORT

**Date:** 30 November 2026  
**Architecture:** PostgreSQL `pg_advisory_xact_lock` Atomic Spend Reservation + Secondary Local Fast-Path Guard  
**Primary Implementation Files:**
- [distributed-store.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/integrations/distributed-store.ts)
- [financial-controls.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/integrations/financial-controls.ts)
- [gateway.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/integrations/gateway.ts)
- [apify.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/providers/apify.ts)
- [apify.test.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/providers/apify.test.ts)

---

## 1. Executive Summary

Before deploying to Vercel Production, Viewora's Apify budget enforcement was audited and upgraded so process-local `inFlightReservedUsd` is strictly a **secondary fast-path guard**, while **durable, atomic, cross-instance PostgreSQL transactions** serve as the authoritative budget protection layer across all Vercel serverless instances.

Zero schema migrations were required: all reservations, settlements, refunds, expired-reservation recoveries, and emergency kill switches operate atomically on existing `cost_budgets` and `operational_metrics` tables accessible to the restricted `viewora_app` database role.

---

## 2. Pre-Deployment Security Gaps Identified & Closed

| Gap Discovered During Audit | Remediation Implemented |
| :--- | :--- |
| `reserveDistributedApiBudget()` previously checked only global caps (`$15/day`, `$200/month`), allowing multi-instance Apify traffic to exceed stricter provider caps (`$1/day`, `$4/month`, remaining platform allowance). | Upgraded `reserveDistributedApiBudget()` to atomically enforce **lowest-applicable caps across Global, Provider env (`APIFY_DAILY_BUDGET_USD`, `APIFY_MONTHLY_BUDGET_USD`), DB `cost_budgets`, request overrides, and remaining Apify platform allowance** inside `pg_advisory_xact_lock('viewora:distributed_api_budget')`. |
| No `idempotencyKey` deduplication on PostgreSQL spend reservations, risking double-reservations on serverless retries. | Stored `reservationId`, `idempotencyKey`, `status: 'reserved'`, and `expiresAt` in `operational_metrics.labels`; retries with an active/settled `idempotencyKey` return `{ allowed: true, deduplicated: true }` with zero double charge. |
| No automatic recovery of expired un-reconciled reservations left behind by crashed serverless functions. | Implemented `recoverExpiredDistributedReservations()` and invoked it automatically inside every advisory-locked reservation transaction, reclaiming expired holds via idempotent compensating rows (`reconciliation: 'expired_recovered'`). |
| `gateway.ts` previously ran `reserveDistributedApiBudget()` before TTL cache lookup and swallowed DB errors with `.catch(() => null)` (fail-open). | Moved TTL cache lookup **before** PostgreSQL reservation (cache hits spend `$0`); enforced **fail-closed HTTP `503`** if PostgreSQL reservation throws on any paid call (`estimatedCostUsd > 0`); centralized idempotent settlement/refund (`reconcileApiSpendReservation()` with `reservationId`) on success, HTTP/validation/timeout failure, circuit-open, and rate-limit exits. |

---

## 3. Verified Security Controls Checklist

| Requirement | Mechanism | Verification Status |
| :--- | :--- | :---: |
| **Cross-Instance Concurrent Request Protection** | `SELECT pg_advisory_xact_lock(hashtext('viewora:distributed_api_budget'))` serializes concurrent reservations across separate Vercel serverless instances | **VERIFIED** (Unit + Transactional Multi-Instance Test + Hosted Neon PG 18.7) |
| **Atomic PostgreSQL Budget Reservations** | Single ACID transaction reads `cost_budgets` + `operational_metrics`, enforces global & provider caps, and inserts reservation row atomically | **VERIFIED** |
| **Reservation Settlement & Refund** | `reconcileApiSpendReservation()` settles exact `actualUsd` (`settled`) or refunds unused/failed holds (`failed_refunded`) under advisory lock; duplicate reconciliation on the same `reservationId` returns `alreadyReconciled: true` (zero double-refund) | **VERIFIED** |
| **Idempotency Protection** | Identical `idempotencyKey` on active/settled reservation deduplicates without creating a second debit row | **VERIFIED** |
| **Expired Reservation Recovery** | Stale `status: 'reserved'` rows past `expiresAt` are atomically compensated (`expired_recovered`), restoring daily/monthly capacity without leaking budget | **VERIFIED** |
| **Daily & Monthly Budget Exhaustion** | Rejects calls exceeding `min(Global, Provider, DB, Allowance)` with HTTP `429` before any outbound network request | **VERIFIED** |
| **Provider & Global Emergency Shutdown** | Persistent `cost_budgets.kill_switch_active` for `'global_api'` and `'provider:apify_public_instagram'` immediately halts all serverless instances | **VERIFIED** |
| **Fail-Closed Outage Behavior** | Paid calls (`estimatedCostUsd > 0`) return HTTP `503` if PostgreSQL reservation store is unreachable | **VERIFIED** |

---

## 4. Effective Spending & Result Ceilings (Production Baseline)

| Limit Dimension | Configured Ceiling | Effective Enforced Ceiling | Binding Source |
| :--- | :---: | :---: | :--- |
| **Daily Apify Budget** | `$1.00` (Global `$15.00`) | **`<= $1.00`** | `APIFY_DAILY_BUDGET_USD` |
| **Monthly Apify Budget** | `$4.00` (Global `$200.00`) | **`<= $4.00`** | `APIFY_MONTHLY_BUDGET_USD` |
| **Apify Platform Allowance** | `$5.00` (`$4.73` remaining) | **`<= $4.73`** (or lower if monthly remaining < `$4.73`) | Apify Free Plan Allowance |
| **Maximum Cost Per Run** | `$0.10` | **`<= $0.10`** | `APIFY_MAX_COST_PER_RUN_USD` |
| **Maximum Results Per Run** | `10` | **`<= 10`** | `APIFY_MAX_RESULTS_PER_RUN` |

All effective caps are verified via automated tests in [apify.test.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/providers/apify.test.ts) (`13/13` tests passing; **138/138** total suite passing) with **zero live Actor executions** and `$0.00` recorded in Neon PostgreSQL `operational_metrics`.
