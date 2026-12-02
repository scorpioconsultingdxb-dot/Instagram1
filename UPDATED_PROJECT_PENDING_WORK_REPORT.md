# VIEWORA — Updated Project Pending Work Report (Post-Phase 9)

**Date:** 2026-12-02  
**Current Project Status:** **Pre-Launch Commercial Hold** (all engineering optimization & verification completed locally; live production remains on deployment `dpl_z7N1tq7AZKrfDJFLuZ6mCzvEsFzs` with all external paid providers disabled and `$0.00` spent).

---

## 1. Completed & Verified Engineering Foundation (Phases 1–9)

- Next.js `15.5.29` multilingual SaaS application (`en`, `pt-BR`, `es`, `fr`, `de`) with `323/323` statically/dynamically generated routes.
- Independent Hosted Neon PostgreSQL `18.7` database with Row-Level Security (RLS) and restricted runtime role `viewora_app`.
- Independent authentication, RBAC (`super_admin` through `user`), Personal Digital HQ, Customer Dashboard (code-split), 12 Free Instagram Tools, Competitor Studio, Report Builder, and Super Admin Console (with paginated users & immutable audit logs).
- Apify & Google Gemini integrations built, hardened with distributed PostgreSQL spending reservations and kill switches, read-only verified (`$0.00` spent), and held strictly disabled (`PROVIDER_APIFY_ENABLED=false`, `PROVIDER_GEMINI_ENABLED=false`).
- Default Light Mode across all 5 locales with manual Dark Mode toggle persisted locally and in PostgreSQL (`user_profiles.theme_preference`).
- Phase 9 Performance, Accessibility, SEO & Competitive Excellence complete (`100` Desktop Lighthouse Perf/A11y/BP/SEO, `92–99` Mobile Lighthouse Perf, `29/29` test suites / `155/155` tests passing, `0` npm vulnerabilities).

---

## 2. Genuine Local Environment Blockers

| Blocker | Details | Mitigation / Status |
|---|---|---|
| **Local PostgreSQL 14.25 Execution on Windows** | Windows Smart App Control / WDAC blocks local `postgres.exe` spawning (`CreateProcess() error code 4551`). | Windows security protections intentionally left intact. Hosted Neon PostgreSQL (`db:hosted:health`) + repository/unit test suites provide full verification. |
| **Minor `/de` Tablet-Only Overflow (`768px`)** | `11px` horizontal overflow exclusively on `/de` at `768px` (zero overflow on all other 53/54 route × viewport combinations). | Low-severity responsive polish item to tighten German tablet label spacing before commercial launch. |

---

## 3. Pending Work Blocked on Official Domain Purchase

The following items intentionally remain on hold until the owner purchases and binds Viewora's official production domain:

1. **Custom Domain & DNS Binding:** Purchase official domain, attach to Vercel Production, configure TLS/apex redirect, and update `NEXT_PUBLIC_APP_URL` so canonical URLs, `sitemap.xml`, `robots.txt`, and OpenGraph tags resolve to the official brand domain.
2. **Transactional Email (Resend) Domain Verification:** Configure SPF, DKIM, and DMARC DNS records on the official domain, verify sender identity in Resend, and enable `PROVIDER_RESEND_ENABLED` / `EMAIL_NOTIFICATIONS_ENABLED` only after owner sign-off.
3. **Official Meta Business Discovery / OAuth App Review:** Bind official domain privacy policy, terms of service, data deletion callback URL, and OAuth redirect URIs for Meta App Review (for own-account insights).
4. **Search Engine Indexing & Field Telemetry:** Submit official-domain `sitemap.xml` to Google Search Console / Bing Webmaster Tools and collect real-user CrUX Core Web Vitals (including field INP) once real traffic arrives.
5. **Commercial Payment Gateway Integration:** Integrate and activate an approved payment processor only after domain, legal entity, and owner commercial launch authorization (`PAYMENTS_ENABLED=false`, `NEXT_PUBLIC_PAYMENTS_ENABLED=false` remain locked).

---

## 4. Pending Owner Approvals & Controlled Next Steps

| Action | Owner Approval Required? | Current State |
|---|---|---|
| **Controlled Vercel Production Deployment of Phase 9 Optimizations** | **YES — Explicit owner authorization required** | Ready (`next build`, `155/155` tests, `0` lint/type/audit issues). Not deployed during hold. |
| **Optional Composite Index Migration (`saved_profiles (workspace_id, created_at DESC)`)** | **YES — Maintenance/DDL approval required** | Identified via Stage 81/87 `EXPLAIN`; not urgent at current low row count; safe to apply concurrently prior to public scale. |
| **Apify Controlled Pilot Activation (`PROVIDER_APIFY_ENABLED=true`)** | **YES — Explicit owner authorization + commercial terms confirmation** | Held disabled (`$0.00` spent); `$1/day`, `$4/month`, `$0.10/run` limits verified. |
| **Gemini AI Activation (`PROVIDER_GEMINI_ENABLED=true`)** | **YES — Explicit owner authorization** | Held disabled (`$0.00` spent); `$1/day`, `$5/month` limits verified. |
| **Public User Registration (`PUBLIC_REGISTRATION_ENABLED=true`)** | **YES — Explicit owner launch approval** | Held disabled during pre-launch hold. |
