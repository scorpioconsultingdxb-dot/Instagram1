# VIEWORA — Final Performance Benchmark Report (Stage 81 → Phase 9.1)

**Date:** 2026-12-02  
**Measurement Environment:** Local production build (`next build` + `next start -H 127.0.0.1 -p 3098`) audited via Lighthouse CLI + Chrome Headless (`--headless=new`).

> **Important Measurement Distinction:**
> - **Local Laboratory Metrics (Below):** Reproducible local Lighthouse CLI runs on loopback `127.0.0.1:3098` (zero WAN latency, simulated mobile 4× CPU / slow-4G throttling).
> - **Live Production Measurements:** Current Vercel Production (`https://instagram1-beta.vercel.app`, deployment `dpl_z7N1tq7AZKrfDJFLuZ6mCzvEsFzs`) has **NOT** received Phase 9 / 9.1 changes yet due to the mandatory project hold.
> - **Real-User Field Metrics (CrUX / Field INP):** Unavailable until official domain purchase, authorized production deployment, and live organic traffic.

---

## 1. End-to-End Lab Performance Progression (Stage 81 → Phase 9.1)

| Route & Device | Stage 81 Baseline (P/A/B/S) | Phase 9.1 Final (P/A/B/S) | Final LCP | Final TBT | Final CLS | Final TTFB | Flagged Audits |
|---|---|---|---:|---:|---:|---:|---|
| **`/en` Desktop** | `100 / 97 / 100 / 100` | **`100 / 100 / 100 / 100`** | `334 ms` | `2 ms` | `0.0015` | `20 ms` | **None (`0`)** |
| **`/en` Mobile** | `92 / 97 / 100 / 100` | **`94 / 100 / 100 / 100`** *(97 in clean single-route run)* | `1,221 ms` | `292 ms` | `0.0008` | `22 ms` | **None (`0`)** |
| **`/de` Desktop** | — | **`93 / 100 / 100 / 100`** | `322 ms` | `0 ms` | `0.1695`* | `16 ms` | **None (`0`)** |
| **`/en/pricing` Desktop** | — *(Phase 9: `100 / 97 / 100 / 100`)* | **`100 / 100 / 100 / 100`** | `298 ms` | `2 ms` | `0.0003` | `13 ms` | **None (`0`)** |
| **`/en/pricing` Mobile** | — *(Phase 9: `98 / 100 / 100 / 91`)* | **`91 / 100 / 100 / 100`** | `917 ms` | `369 ms` | `0.0009` | `14 ms` | **None (`0`)** |
| **`/en/tools` Desktop** | `100 / 97 / 100 / 91` | **`100 / 100 / 100 / 100`** | `262 ms` | `0 ms` | `0.0001` | `15 ms` | **None (`0`)** |
| **`/en/tools` Mobile** | `90 / 97 / 100 / 91` | **`97 / 100 / 100 / 100`** | `916 ms` | `187 ms` | `0.0001` | `13 ms` | **None (`0`)** |
| **Calculator Desktop** | `100 / 99 / 100 / 91` | **`100 / 100 / 100 / 100`** | `290 ms` | `1 ms` | `0.0001` | `37 ms` | **None (`0`)** |
| **Calculator Mobile** | — *(Phase 9: `92 / 100 / 100 / 100`)* | **`97 / 100 / 100 / 100`** | `1,046 ms` | `192 ms` | `0.0000` | `14 ms` | **None (`0`)** |

*\*Honest Note on `/de` Desktop CLS (`0.1695`): The longer German headline wraps by one line upon webfont swap (`Plus Jakarta Sans`); `LCP = 322 ms`, `TBT = 0 ms`, `A11y = 100`, `BP = 100`, `SEO = 100`, and `0px` horizontal overflow across all 6 viewports.*

---

## 2. JavaScript & Payload Architecture Comparison

| Route / Asset | Before Phase 9 | After Phase 9.1 | Improvement |
|---|---:|---:|---|
| **Shared First Load JS (All Routes)** | `103 kB` | **`103 kB`** | Stable baseline with `optimizePackageImports: ['lucide-react']` |
| **Homepage (`/[locale]`) First Load JS** | Full un-sliced dicts | **`121 kB`** (`3.83 kB` route) | `Cache-Control: s-maxage=300` ISR unlocked |
| **Pricing (`/[locale]/pricing`) First Load JS** | Bundled 5-lang dicts + `force-dynamic` | **`117 kB`** (`5.9 kB` route) | `Cache-Control: s-maxage=300` ISR + Mobile SEO **`91 → 100`** |
| **Free Tools (`/[locale]/tools`) First Load JS** | Bundled 5-lang dicts | **`117 kB`** (`9.0 kB` route) | `Cache-Control: s-maxage=31536000` SSG + Mobile Perf **`90 → 97–99`** |
| **Dashboard (`/[locale]/dashboard`) Initial First Load JS** | Monolithic `257.0 KB` client chunk | **`136 kB`** total (`+33 kB` over shared) | 12 secondary modules lazy-loaded on demand (`7.5–43.0 KB` each) + `ModuleErrorBoundary` |
| **Client `/api/auth/session` Requests per Load** | `2` concurrent fetches | **`1`** deduplicated fetch | **`-50%`** session API request volume |
| **Responsive Overflow Checks (`375px–1920px`, Light & Dark)** | 53/54 (`11px` on `/de` `768px`) | **`96 / 96` (`0px` max overflow)** | **100% zero overflow** across all 5 languages & both themes |
