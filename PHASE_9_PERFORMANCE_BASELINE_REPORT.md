# VIEWORA — PHASE 9 PERFORMANCE BASELINE REPORT (STAGE 81)

**Measurement Date:** 2 December 2026 (`07:00 UTC`)  
**Environment:** Local Next.js `15.5.29` production build (`npx next start -H 127.0.0.1 -p 3098`), Node `v24.19.0`, Windows 11, Google Chrome Headless via Lighthouse CLI; Hosted Neon PostgreSQL `18.7 (3190d2f)` via restricted `viewora_app` runtime role.  
**Important Methodology Disclosure:** All Lighthouse measurements below are **laboratory measurements** against a local production server (not real-user field Core Web Vitals / CrUX data). Hosted Neon PostgreSQL latencies include cross-region WAN RTT from the developer workstation to Neon.

---

## 1. Lighthouse Desktop & Mobile Baseline (Pre-Optimization)

| Route | Preset | Perf | A11y | Best Practices | SEO | FCP | LCP | TBT | CLS | TTFB | Total Transfer |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `/en` (Homepage) | Desktop | `100` | `97` | `100` | `100` | `392ms` | `392ms` | `3ms` | `0.0016` | `35ms` | `303.2 KB` |
| `/en` (Homepage) | Mobile | **`92`** | `97` | `100` | `100` | `1,381ms` | `1,381ms` | **`351ms`** | `0.0000` | `40ms` | `299.1 KB` |
| `/en/tools` (Free Tools Hub) | Desktop | `100` | `97` | `100` | **`91`** | `326ms` | `326ms` | `14ms` | `0.0001` | `44ms` | `309.2 KB` |
| `/en/tools` (Free Tools Hub) | Mobile | **`90`** | `97` | `100` | **`91`** | `923ms` | `923ms` | **`398ms`** | `0.0001` | `32ms` | `297.8 KB` |
| `/en/tools/instagram-engagement-calculator` | Desktop | `100` | `99` | `100` | **`91`** | `289ms` | `289ms` | `7ms` | `0.0001` | `27ms` | `288.1 KB` |
| `/en/login` (Auth) | Desktop | `100` | `100` | `100` | `54` *(intentional `noindex`)* | `275ms` | `275ms` | `0ms` | `0.0000` | `24ms` | `305.2 KB` |

---

## 2. HTTP Payload, Cache-Control & Response Time Baseline

| Route | HTTP | HTML / JSON Size | Cache-Control Observed | First Req | Median (3 runs) |
| :--- | :---: | :---: | :--- | :---: | :---: |
| `/en` | `200` | **`195.6 KB`** | `private, no-cache, no-store, max-age=0, must-revalidate` | `146.5ms` | `82.3ms` |
| `/pt-BR` | `200` | **`197.2 KB`** | `private, no-cache, no-store, max-age=0, must-revalidate` | `89.4ms` | `89.4ms` |
| `/es` | `200` | **`196.8 KB`** | `private, no-cache, no-store, max-age=0, must-revalidate` | `83.4ms` | `81.5ms` |
| `/fr` | `200` | **`197.7 KB`** | `private, no-cache, no-store, max-age=0, must-revalidate` | `73.3ms` | `82.1ms` |
| `/de` | `200` | **`196.9 KB`** | `private, no-cache, no-store, max-age=0, must-revalidate` | `55.9ms` | `66.1ms` |
| `/en/tools` | `200` | `79.1 KB` | `private, no-cache, no-store, max-age=0, must-revalidate` | `47.2ms` | `47.0ms` |
| `/en/tools/instagram-viewer` | `200` | `81.6 KB` | `private, no-cache, no-store, max-age=0, must-revalidate` | `39.4ms` | `39.4ms` |
| `/en/tools/instagram-engagement-calculator` | `200` | `86.4 KB` | `private, no-cache, no-store, max-age=0, must-revalidate` | `35.6ms` | `44.4ms` |
| `/en/pricing` | `200` | `96.3 KB` | `private, no-cache, no-store, max-age=0, must-revalidate` | `49.0ms` | `46.9ms` |
| `/en/login` | `200` | `53.0 KB` | `private, no-cache, no-store, max-age=0, must-revalidate` | `32.7ms` | `32.7ms` |
| `/en/register` | `200` | `57.0 KB` | `private, no-cache, no-store, max-age=0, must-revalidate` | `32.8ms` | `32.8ms` |
| `/api/providers/health` | `200` | `1.2 KB` | *(none)* | `19.7ms` | `19.7ms` |

---

## 3. JavaScript & CSS Bundle Baseline (`.next/static`)

- **Shared First Load JS across all routes:** `103 kB` (gzipped)
- **Single Largest CSS file:** `91.5 KB` raw (`29fbf387fd8311df.css`)
- **Top Largest Uncompressed JS Chunks:**
  1. `1940-*.js`: **`257.0 KB`** (monolithic Customer Dashboard + statically imported AI/Research/Report/Competitor/Chart modules)
  2. `framework-*.js`: `213.9 KB` (React 19 runtime)
  3. `1255-*.js`: `170.1 KB` (Next.js core)
  4. `4bd1b696-*.js`: `169.0 KB` (React DOM)
  5. `main-*.js`: `119.7 KB`
  6. `polyfills-*.js`: `110.0 KB`
  7. `3083-*.js`: **`106.8 KB`** (`AdminConsole.tsx` — `166.5 KB` / `3,124` lines monolithic file)
  8. `page-*.js` (Home / Tools / Profile HQ): `67.3 KB`, `55.6 KB`, `48.6 KB`

---

## 4. Hosted Neon PostgreSQL Baseline (`viewora_app`, Read-Only)

- **Cold Connect + Ping (`SELECT 1`):** `2,554.7ms` (cross-region WAN TLS handshake + Neon compute wake)
- **Warm Query Latencies (WAN RTT included):**
  - `plans_ordered` (5 rows): `1,031.8ms`
  - `feature_flags` (5 rows): `988.6ms`
  - `system_settings_apify` (1 row): `992.0ms`
  - `operational_metrics_spend`: `985.3ms`
  - `audit_logs_recent_20` (6 rows): `1,001.6ms`
- **`EXPLAIN` Query Plan Audit:**
  - `audit_logs` (`ORDER BY created_at DESC LIMIT 20`): **Index Scan** on `audit_logs_created_at_idx` (optimal).
  - `operational_metrics` (`metric_name = 'api_spend_usd' AND recorded_at >= monthStart`): **Index Scan** on `operational_metrics_metric_name_recorded_at_idx` (optimal).
  - `saved_profiles` (`ORDER BY created_at DESC LIMIT 25` under RLS): **Seq Scan + Sort** with RLS filter `app.is_workspace_member(workspace_id)` — candidate for a backward-compatible composite index `(workspace_id, created_at DESC)` when dataset grows.

---

## 5. Priority Bottlenecks Identified for Stages 82–89

1. **Bloated Public HTML & Full Dictionary Serialization (`195.6 KB` on `/en`):** `SiteHeader` and client widgets receive the entire `Dictionary` object (`dict`) instead of minimal prop slices, inflating RSC payload and mobile hydration TBT (`351ms–398ms`).
2. **Duplicate Client `/api/auth/session` Fetches:** `SiteHeader` and `ThemeProvider` each independently fetch `/api/auth/session` on every pathname navigation.
3. **Monolithic Client Bundles (`CustomerDashboard.tsx` `257 KB` chunk; `AdminConsole.tsx` `166.5 KB` source):** Heavy secondary tabs (Charts, AI Studio, Competitor Studio, Report Builder, Research Pro, Agency, Automation) are statically imported instead of dynamically code-split with `next/dynamic`.
4. **Public Page `no-store` Preventing Back/Forward Cache (`bf-cache` failure):** `HomePage` uses `force-dynamic` and `RootLayout` reads `headers()` on every request; public static/tool pages should avoid blocking bfcache where possible while keeping all authenticated routes strictly `private, no-store`.
5. **Missing `meta-description` on `/[locale]/tools` & `/[locale]/tools/[slug]`:** Pulls Lighthouse SEO down from `100` to `91`.
6. **WCAG Color Contrast & Heading Order Findings:** Pulls Lighthouse Accessibility from `100` to `97` (Home/Tools) and `99` (Tool Calculator).
7. **Sequential DB Reads on Homepage & Missing Static Catalog Micro-Caching:** `HomePage` sequentially awaits `checkAllHealth()` then `loadConfiguredPlans()` instead of `Promise.all` + short-TTL server caching for public plan metadata.
8. **Environment Limitation:** Local PostgreSQL `14.25` remains blocked by Windows Smart App Control / WDAC (`CreateProcess() error 4551`); all PostgreSQL verification uses isolated test harnesses or read-only hosted Neon queries without weakening Windows security.
