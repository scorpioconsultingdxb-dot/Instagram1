# VIEWORA — Apify Super Admin Panel Improvements Report

**Date:** 2026-11-30  
**Modified UI & API Files:** [AdminConsole.tsx](file:///c:/Users/Scorpio/Videos/Instagram/src/components/admin/AdminConsole.tsx), [apify.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/providers/apify.ts), [admin/integrations/route.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/app/api/admin/integrations/route.ts), [admin/overview/route.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/app/api/admin/overview/route.ts), [admin/actions/route.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/app/api/admin/actions/route.ts), [admin/page.tsx](file:///c:/Users/Scorpio/Videos/Instagram/src/app/%5Blocale%5D/admin/page.tsx), [admin/[section]/page.tsx](file:///c:/Users/Scorpio/Videos/Instagram/src/app/%5Blocale%5D/admin/%5Bsection%5D/page.tsx)

---

## 1. Completed Super Admin Panel Enhancements (Task 3)

Every requested visibility and governance improvement has been implemented cleanly inside the **Apify Primary Public Data Provider Control Panel** under `/en/admin` → **Integration Center**:

| Enhancement | Implemented Display & Behavior |
|---|---|
| **Persistent Connection Status** | Badge displays `Connection: verified (postgresql)` (or `unverified` / `failed`), hydrated from `public.system_settings` across Vercel serverless cold starts and browser reloads. |
| **Last Verified, Last OK & Last Fail Timestamps** | Displays `Last Verified` inside the Account Plan KPI card plus `Last OK` and `Last Fail` timestamps in the diagnostic strip, alongside measured `Latency: Nms`. |
| **Account Plan & Remaining Platform Allowance** | Dedicated KPI tiles showing `Account Plan` (`FREE`, etc.) and `Platform Allowance` (`\$4.73 left`, `\$0.27 / \$5.00`). |
| **Effective Daily & Monthly Budgets + Global Clarification** | Dedicated KPI tile displaying **Effective Daily / Monthly** (`\$1.00 / \$4.00`) alongside `Global cap` (`\$15 / \$200`) plus an explicit **Budget Precedence Policy** banner clarifying Global vs. Provider vs. Actor vs. Membership vs. Platform Allowance precedence. |
| **Configured vs. Effective Actor Limits** | Actor table renders **two distinct columns**: `Configured Actor Cap` (`20 items / \$0.25`) next to `Effective Enforced Cap` (`10 items / \$0.10`, highlighted) so administrators never confuse static Actor ceilings with enforced runtime limits. |
| **Separate Read-Only Verification vs. Actor Execution Counters** | Dedicated **`Read-Only Checks ($0)`** KPI card (`readOnlyVerificationCount` + latency) strictly separated from **`Actor Runs / Results / Failed`** KPI card (`0 / 0 / 0`), eliminating any confusion between free read-only probes and paid Actor runs. |
| **Estimated vs. Confirmed Costs** | Dedicated **`Est. vs Confirmed USD`** card (`\$0.0000 / \$0.0000`) explicitly labeled **`Not confirmed invoice`**. |
| **Direct Apify Console Link** | External **`Open Apify Console ↗`** button linking securely to `https://console.apify.com/` (`target="_blank" rel="noopener noreferrer"`). |
| **Technically Registered vs. Legally Authorized Distinction** | Displays `Registered vs Authorized Actors: 5 registered / 0 legally authorized` and marks every Actor row **`NOT AUTHORIZED (PENDING LEGAL REVIEW)`**. Zero compliance items are auto-approved. |
| **Direct Apify Governance Checklist Jump** | **`Apify Checklist (0/10)`** button automatically selects `apify_public_instagram` in the 10-Point Provider Activation Readiness Checklist and scrolls directly to `#apify-governance-checklist`. |
| **Owner-Only Controlled Pilot Console** | Embedded directly beneath the Actor table, showing **`LOCKED — PENDING COMMERCIAL APPROVAL`**, exact missing gates, and disabled execution controls until all commercial permissions and `PROVIDER_APIFY_ENABLED=true` are satisfied. |

---

## 2. Security & Zero-Exposure Verification

- **Raw Secrets Never Surfaced:** Displays only `Credential: apify_api_***…*** (configured, N chars)` and `Webhook Secret: Configured`.
- **RBAC Protected:** All Admin APIs and pages remain strictly gated behind authenticated `super_admin` / authorized admin sessions and same-origin CSRF checks.
- **No Auto-Approvals:** All 10 governance checklist items default strictly to `false` until individually reviewed and recorded by the Super Admin.
