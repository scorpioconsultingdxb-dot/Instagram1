# VIEWORA — Apify Actor Evaluation & Minimum Recommended Set

**Date:** 2026-11-30  
**Evaluation Basis:** Official Apify Store documentation, Apify REST API v2 contracts, Apify-maintained Actor prioritization, functional overlap analysis, and strict commercial/legal authorization scrutiny.

> **Critical Compliance Rule:** Public visibility on Instagram or commercial listing on the Apify Store is **NOT** proof of legal authorization to collect, store, commercially display, or export data. Every Actor below carries `legalAuthorizationStatus: pending_legal_review` until legal counsel clears Instagram/Meta Terms, Apify Terms, privacy laws, and copyright boundaries.

---

## 1. Comprehensive Evaluation of All 9 Candidate Actors

| # | Actor ID | Maintainer | Pricing Model & Indicative Cost (USD / 1,000 results) | Primary Input Schema | Primary Output Fields | Overlap & Reliability Assessment | Viewora Recommendation |
|---|---|---|---|---|---|---|---|
| 1 | `apify/instagram-scraper` | **Apify (Official)** | Pay-per-result: `~$2.70` (Free) down to `~$1.50` (Business+) | `directUrls`, `resultsType` (`posts`/`details`/`comments`/`stories`), `resultsLimit`, `search`, `searchType` | Polymorphic union of profiles, posts, reels, hashtags, comments, places | **High overlap** with #2, #3, #4, #5, #6, #7. Higher per-item cost for posts/reels than dedicated Actors and broader polymorphic output schema increases validation/cost-overrun risk. | **EXCLUDE from allowlist** — use specialized Actors (#2, #4, #6) for predictable schemas and 40–75% lower post/reel cost. |
| 2 | `apify/instagram-profile-scraper` | **Apify (Official)** | Pay-per-result: `~$2.60` (Free) down to `~$1.60` (Business+) | `{ usernames: string[] }` | `username`, `fullName`, `biography`, `externalUrl`, `followersCount`, `followsCount`, `postsCount`, `verified`, `isBusinessAccount`, `businessCategoryName`, `private`, `latestPosts[]` (~12 items) | High reliability for public handles; logged-out posture (no IG credentials). Single 1-result lookup returns profile + latest ~12 posts (`~$0.0016–$0.0026/lookup`). | **CORE MINIMUM #1 (Primary)** — covers Viewer, Profile/Bio Analyzer, Engagement Calculator, Competitors, Influencer, Research Pro, Historical Observations. |
| 3 | `apify/instagram-post-scraper` | **Apify (Official)** | Pay-per-result: `~$1.00` (Free) down to `~$0.30–$0.45` (Starter/Scale/Business) | `{ username: string[], resultsLimit: number }` | `id`, `shortCode`, `type`, `caption`, `likesCount`, `commentsCount`, `timestamp`, `hashtags`, `mentions`, `coauthorProducers` | Overlaps with `latestPosts` (~12 posts) already bundled inside #2. Useful **only** when Pro/Agency users explicitly request deeper (>12) post history. | **OPTIONAL EXPANSION #4** — keep gated behind Pro/Agency quota; unnecessary for initial launch. |
| 4 | `apify/instagram-reel-scraper` | **Apify (Official)** | Pay-per-result: `~$1.00` (Free) down to `~$0.50` (higher tiers) | `{ username: string[], resultsLimit: number }` | `id`, `shortCode`, `videoPlayCount`, `videoViewCount`, `likesCount`, `commentsCount`, `videoDuration`, `musicInfo`, `caption`, `hashtags`, `timestamp` | Dedicated Reels schema with play/view/audio metadata not fully covered by generic profile posts. Never download or re-host video binaries. | **CORE MINIMUM #2** — required for Reels Analytics module. |
| 5 | `apify/instagram-comment-scraper` | **Apify (Official)** | Pay-per-result: `~$2.60` (Free) down to `~$1.40–$1.50` (higher tiers) | `{ directUrls: string[], resultsLimit: number }` | Comment text, commenter `ownerUsername`, timestamps, like counts, replies | **High privacy & GDPR/CCPA risk**: collects personal usernames and free-text speech of third-party commenters who are not public creators/brands. High result volume multiplies cost rapidly. | **EXCLUDE / DEFER** — disproportionate privacy risk and cost vs. Viewora core value. |
| 6 | `apify/instagram-hashtag-scraper` | **Apify (Official)** | Pay-per-result: `~$2.70` (Free) down to `~$1.50–$1.90` (Scale/Business) | `{ hashtags: string[], resultsLimit: number }` | Public posts tagged with `#hashtag`, likes/comments, co-occurring hashtags, timestamps | Purpose-built for Hashtag Research; strictly cap `resultsLimit` (`<= 20–50`) to control per-search spend. | **CORE MINIMUM #3** — powers Hashtag Research module. |
| 7 | `apify/instagram-search-scraper` | **Apify (Official)** | Pay-per-result: `~$2.70` (Free) down to `~$1.50` (higher tiers) | `{ search: string, searchType: 'user'|'hashtag'|'place', searchLimit: number }` | Public matching handles, hashtag names, or places | Partial overlap with direct `@handle` lookup (#2) and hashtag lookup (#6). Useful for keyword-based creator discovery once search quotas are funded. | **OPTIONAL EXPANSION #5** — allowlisted for controlled future discovery; not required for MVP launch. |
| 8 | `apify/facebook-ads-scraper` | **Apify (Official)** | Pay-per-result: `~$5.80` (Free), discounted on paid tiers | `{ urls: [{ url: 'https://www.facebook.com/ads/library/...' }], count: number }` | Meta Ad Library creative metadata, spend/impression bands (EU/political), page IDs, active status | **Non-Instagram core scope**; highest per-1k cost (`$5.80`). Note: Meta offers an official Ad Library API for eligible uses. | **EXCLUDE from Instagram MVP** — evaluate separately only if Viewora launches a dedicated Ad Intelligence tier. |
| 9 | `apify/google-search-scraper` | **Apify (Official)** | Pay-per-result / SERP page: varies widely (`$0.35–$10+/1k` depending on depth) | `{ queries: string, maxPagesPerQuery: number, resultsPerPage: number }` | Organic SERP URLs, titles, descriptions, related queries | **Non-Instagram scope**; Viewora has no SERP feature requiring Google scraping, and scraping Google adds separate ToS/CAPTCHA friction. | **EXCLUDE** — outside Viewora product scope. |

---

## 2. Overlap Analysis & Minimum Recommended Actor Architecture

### Why NOT Use the Omnibus `apify/instagram-scraper` Alone?
- **Schema Safety:** Specialized Actors emit tight, predictable JSON schemas validated cleanly by Zod (`apifyProfileItemSchema`, `apifyReelItemSchema`, `apifyHashtagItemSchema`).
- **Cost Efficiency:** `apify/instagram-post-scraper` (`$0.30–$1.00/1k`) and `apify/instagram-reel-scraper` (`$0.50–$1.00/1k`) are **2x to 5x cheaper** per item than `apify/instagram-scraper` (`$1.50–$2.70/1k`), and `apify/instagram-profile-scraper` bundles ~12 latest posts inside a single 1-result profile lookup!
- **Blast-Radius & Compliance Isolation:** Keeping comment scraping, Facebook Ads, and Google SERP completely off the server-side allowlist prevents accidental PII collection or runaway billing.

### Minimum Recommended Set (3 Core Actors)
1. **`apify/instagram-profile-scraper`** — Covers 9 of 13 Viewora modules in a single 1-item run (`~$0.0016–$0.0026` per cache-miss lookup).
2. **`apify/instagram-reel-scraper`** — Covers Reels Analytics (`12` reels capped = `~$0.006–$0.012` per cache-miss run).
3. **`apify/instagram-hashtag-scraper`** — Covers Hashtag Research (`20` posts capped = `~$0.030–$0.054` per cache-miss run).

### Optional Phase-2 Expansion (2 Actors, Strictly Allowlisted & Quota-Gated)
4. **`apify/instagram-post-scraper`** — Only for Pro/Agency deep post audits (`>12` posts).
5. **`apify/instagram-search-scraper`** — Only for keyword-based public discovery.

---

## 3. Commercial Rights & Authorization Verification Summary

| Question | Honest Finding |
|---|---|
| Does Apify grant Meta/Instagram commercial redistribution rights? | **NO.** Apify provides cloud scraping infrastructure and explicitly places legal compliance responsibility on the customer (Viewora). |
| Does public visibility of an Instagram profile prove permission to store, commercially display, and export? | **NO.** Instagram/Meta Terms of Use prohibit automated data collection without express written permission; GDPR/CCPA still govern public personal data; media assets remain copyrighted by creators. |
| Can any of these Actors be activated before legal sign-off? | **NO.** All Actors remain `disabled` (`PROVIDER_APIFY_ENABLED=false`) pending written legal clearance documented in [APIFY_COMMERCIAL_DATA_COMPLIANCE.md](file:///c:/Users/Scorpio/Videos/Instagram/APIFY_COMMERCIAL_DATA_COMPLIANCE.md). |
