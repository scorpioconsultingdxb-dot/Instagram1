# VIEWORA — Apify Commercial Data & Compliance Review

**Date:** 2026-11-30  
**Compliance Verdict:** **DO NOT ACTIVATE IN PRODUCTION WITHOUT WRITTEN LEGAL COUNSEL SIGN-OFF.**  
**Current Code Posture:** Strictly disabled (`PROVIDER_APIFY_ENABLED=false`); commercial routing flags locked (`saasRedistributionAllowed: false`, `customerDisplayAllowed: false`, `exportAllowed: false`, `aiProcessingAllowed: false`).

---

## 1. Fundamental Compliance Principle

**Public visibility on Instagram and commercial availability on the Apify Store do NOT constitute legal authorization to collect, store, commercially display, cache, or export Instagram data in a multi-tenant SaaS product.**

Viewora must evaluate four distinct legal and contractual layers before enabling any Apify Actor in production.

---

## 2. Four-Layer Legal & Platform Terms Review

### Layer 1 — Instagram / Meta Terms of Use & Platform Policies
- **Automated Collection Clause:** Meta / Instagram Terms of Use prohibit automated data collection (scraping, harvesting, bots) from Instagram without Meta's express prior written permission.
- **Enforcement & Technical Risk:** Even logged-out public extraction via third-party infrastructure carries real contractual/enforcement risk from Meta (IP/proxy blocks, cease-and-desist notices, potential civil claims if terms or technical barriers are circumvented, and **direct risk to Viewora's official Meta Developer App Review** if Viewora simultaneously applies for Meta Graph API / Business Discovery approval!).
- **Strategic Conflict Warning:** If Viewora intends to rely on Official Meta Graph API (`PROVIDER_META_ENABLED`) or Connected-Account Insights (`PROVIDER_AUTHORIZED_INSIGHTS_ENABLED`), operating third-party Instagram scrapers in the same product can trigger Meta App suspension or review rejection. Legal counsel and the product owner must explicitly weigh this trade-off before activation.

### Layer 2 — Apify Terms of Service & Actor-Specific Terms
- **Infrastructure-Only Posture:** Apify operates as a cloud automation/scraping platform. Apify's Terms of Service **do not grant Viewora a data license from Meta/Instagram** and explicitly shift responsibility for lawful collection, third-party terms compliance, intellectual property, and privacy obligations onto the Apify customer (Viewora).
- **Actor-Specific Terms:** Official `apify/*` Actors run in a logged-out posture (no Instagram login cookies or credentials), which avoids unauthorized computer-access violations under U.S. CFAA precedent (*hiQ Labs v. LinkedIn* / *Van Buren*), **but does not eliminate contractual, copyright, or international privacy obligations**.

### Layer 3 — Privacy & Data Protection Laws (GDPR, UK GDPR, CCPA/CPRA, LGPD)
- **Public Profiles Still Contain Personal Data:** Under the EU GDPR, UK GDPR, and Brazil's LGPD (relevant because Viewora supports `en`, `pt-BR`, `es`, `de`, `fr`), a public Instagram creator's username, full name, biography, photo, and behavioral engagement metrics are still **personal data**.
- **Required Safeguards Before Processing:**
  - Documented lawful basis (e.g., Legitimate Interest Assessment — LIA — strictly scoped to commercial/creator public profiles, excluding minors and private individuals).
  - Strict minimization: **exclude `apify/instagram-comment-scraper`** (comments expose non-public third-party commenters' identities and opinions with high GDPR risk).
  - Data-subject rights workflow: honor erasure/opt-out requests (do not re-scrape opted-out handles; add a handle suppression list before live launch).
  - Transparent Privacy Policy & Data Transparency page disclosures explaining exact data sources, cache TTLs (`<= 24h` recommended), and deletion policies.
  - Execute Apify's Data Processing Agreement (DPA) and verify EU/US data transfer mechanisms (SCCs).

### Layer 4 — Copyright & Media Redistribution Restrictions
- **No Unauthorized Media Re-Hosting:** Instagram post photos, carousel images, and Reels videos are copyrighted works owned by their creators.
- **Viewora Policy Enforcement:**
  - Display **metadata, statistical metrics, captions excerpts, and links back to Instagram** only — **never** download, proxy-store, watermark-strip, or redistribute copyrighted image/video binaries in Viewora storage or PDF exports.
  - Keep `exportAllowed: false` and `aiProcessingAllowed: false` in `COMMERCIAL_RIGHTS_BY_PROVIDER.apify_public_instagram` until counsel confirms permissible report export and AI summarization boundaries.

---

## 3. Permanent Technical Security & Ethical Boundaries (Enforced in Code)

| Prohibition | Viewora Enforcement Mechanism |
|---|---|
| **No Private Account Access** | `ApifyPublicInstagramProvider.getPublicProfile()` detects `item.private === true` and immediately returns `availability: 'private_account'` with `data: null`, stopping fallback. |
| **No Instagram Credential Collection** | Zero Instagram username/password forms; `requiresInstagramCredentials: false` invariant enforced across `ProviderCapabilities`. |
| **No Authentication Bypass / Hidden Activity Tracking** | No session cookies, no anonymous Story viewers, no "who viewed my profile", no follower-stalking alerts. `getStoryAvailability()` returns `storiesSupported: false`. |
| **No Unapproved Actors** | `executeApprovedApifyActorRun()` strictly rejects any Actor outside `APIFY_APPROVED_ACTORS` (`HTTP 403`) before making any network call. |
| **No Fabricated Metrics or Fake History** | `normalizeApifyProfileItem()` always returns `historicalTrend: []` and explicitly lists missing metrics (`reach`, `impressions`, `saves`, `demographics`, `Stories`) in `meta.limitations`. |
| **No Token Exposure** | Strictly server-side `APIFY_API_TOKEN` via `Authorization: Bearer` header; SSRF locked to `api.apify.com`; `redactSecretsAndPii()` scrubs `apify_api_*`; Super Admin shows masked status only. |

---

## 4. Mandatory Pre-Activation Legal & Governance Checklist

Do **not** flip `PROVIDER_APIFY_ENABLED=true` until every box below is formally signed off:

- [ ] **1.** Qualified legal counsel reviews Instagram/Meta Terms, Apify Terms, and Meta Developer App compatibility risk.
- [ ] **2.** Written determination confirms permitted scope (commercial display, caching TTL, PDF/CSV export, AI summarization) for each approved Actor.
- [ ] **3.** Apify DPA executed and sub-processor list updated in Viewora Privacy Policy (`/en/privacy` and `/en/data-transparency`).
- [ ] **4.** GDPR/LGPD Legitimate Interest Assessment (LIA) & public-profile opt-out/suppression process implemented.
- [ ] **5.** Creator media copyright rule verified (metadata/statistics only; zero binary image/video redistribution).
- [ ] **6.** All 10 governance checks recorded under `apify_public_instagram` in Super Admin Integration Center.
