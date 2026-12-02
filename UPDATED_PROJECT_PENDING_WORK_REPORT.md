# VIEWORA — Updated Project Pending Work Report (Post-Phase 9.1)

**Date:** 2026-12-02  
**Project Status:** **Pre-Launch Commercial Hold — Phase 9 & Phase 9.1 Local Optimization Accepted & Deployment-Ready**  
**Live Production (Untouched):** `https://instagram1-beta.vercel.app` (`dpl_z7N1tq7AZKrfDJFLuZ6mCzvEsFzs`) — all external paid providers disabled, `$0.00` spent.

---

## 1. Completed & Accepted Engineering Foundation (Phases 1–9.1)

- **Application & Routing:** Next.js `15.5.29` multilingual SaaS (`en`, `pt-BR`, `es`, `fr`, `de`), `323/323` static/ISR/dynamic routes compiling cleanly in `9.9s`.
- **Database & Security:** Hosted Neon PostgreSQL `18.7` (`viewora_app` restricted role, Row-Level Security), independent auth & RBAC, `private, no-store` cache lockdown on all private pages and APIs, admin-triggered ISR revalidation, and `0` npm vulnerabilities across all 401 packages.
- **Performance, UX & Accessibility:**
  - Lighthouse Desktop: **`100 / 100 / 100 / 100`** on `/en`, `/en/pricing`, `/en/tools`, and `/en/tools/instagram-engagement-calculator`.
  - Lighthouse Mobile: **`91–97` Performance**, **`100` Accessibility**, **`100` Best Practices**, **`100` SEO** across Homepage, Pricing, Tools Directory, and Engagement Calculator (zero flagged audits).
  - Responsive QA: **`0px` horizontal overflow across 96/96 route × viewport × theme checks** (`375px`–`1920px`, Light & Dark, all 5 languages — `/de` `768px` footer overflow resolved).
  - Default Light Mode with manual Dark Mode persisted locally and in PostgreSQL (`user_profiles.theme_preference`) verified under emulated OS Dark Mode.
  - Customer Dashboard code-split into `136 kB` initial First Load JS + 12 lazy on-demand modules (`7.5–43.0 KB` each) protected by `ModuleErrorBoundary`.
- **Automated Verification:** **`30/30` test suites, `166/166` passing tests**, `0` TypeScript errors, `0` ESLint warnings/errors.

---

## 2. Known Minor Limitations & Local Environment Constraints

| Item | Details | Impact / Next Action |
|---|---|---|
| **Local PostgreSQL `14.25` on Windows** | Blocked by Windows Smart App Control / WDAC (`CreateProcess() error code 4551`). | Windows security protections preserved untouched. Hosted Neon PostgreSQL (`db:hosted:health`) + repository/unit test suites provide full verification. |
| **`/de` Desktop Webfont-Swap CLS (`0.1695`)** | Longer German hero headline wraps 1 extra line on webfont load (`LCP 322 ms`, `TBT 0 ms`, `A11y/BP/SEO 100`, `0px` overflow). | Non-blocking minor typography polish (optional German hero line-height / `adjustFontFallback` tuning in a future pass). |
| **Lab vs. Field Telemetry** | All Lighthouse metrics are local lab audits; real-user CrUX / field INP cannot be measured until post-launch production traffic arrives. | Monitor Vercel Speed Insights / Search Console CWV once official domain launches. |
| **Manual Screen-Reader WCAG Audit** | Automated Lighthouse Accessibility is `100/100`, which does not substitute for manual NVDA/VoiceOver legal certification. | Schedule manual assistive-tech walkthrough prior to commercial launch. |

---

## 3. Pending Work Blocked on Official Domain Purchase

1. **Official Domain Purchase & DNS Binding:** Bind custom domain to Vercel Production, configure TLS/redirects, and update `NEXT_PUBLIC_APP_URL` for canonical URLs, `sitemap.xml`, `robots.txt`, and OpenGraph metadata.
2. **Resend Transactional Email Authentication:** Configure SPF, DKIM, and DMARC on the official domain before enabling `PROVIDER_RESEND_ENABLED` / `EMAIL_NOTIFICATIONS_ENABLED`.
3. **Official Meta OAuth / Business Discovery App Review:** Attach official domain privacy policy, terms, data deletion callback, and OAuth redirect URIs.
4. **Search Engine Indexing & CrUX Field Monitoring:** Submit official-domain `sitemap.xml` to Google Search Console and Bing Webmaster Tools.
5. **Commercial Payment Gateway Integration:** Deferred until domain, business entity, and explicit owner authorization (`PAYMENTS_ENABLED=false` locked).

---

## 4. Pending Owner Authorizations

| Action | Owner Approval Required? | Status |
|---|---|---|
| **Deploy Phase 9 / 9.1 Optimized Build to Vercel Production** | **YES — Explicit owner command required** | Ready (`30/30` suites / `166/166` tests, `0` vulnerabilities, zero DB/env changes) |
| **Apply `saved_profiles (workspace_id, created_at DESC)` Composite Index Migration** | **YES — Maintenance/DDL approval required** | SQL prepared (`CREATE INDEX CONCURRENTLY` + drop redundant `saved_profiles_workspace_id_idx`); not urgent at `0` live rows |
| **Activate Apify Controlled Pilot (`PROVIDER_APIFY_ENABLED=true`)** | **YES — Explicit owner authorization** | Held disabled (`$0.00` spent; `$1/day`, `$4/month`, `$0.10/run` limits verified) |
| **Activate Gemini AI (`PROVIDER_GEMINI_ENABLED=true`)** | **YES — Explicit owner authorization** | Held disabled (`$0.00` spent; `$1/day`, `$5/month` limits verified) |
| **Open Public User Registration (`PUBLIC_REGISTRATION_ENABLED=true`)** | **YES — Explicit owner launch approval** | Held closed during commercial project hold |
