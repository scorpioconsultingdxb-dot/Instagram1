# VIEWORA — GOOGLE GEMINI API CONFIGURATION GUIDE

**Date:** 30 November 2026  
**Current Integration Status:** **DISABLED** (`PROVIDER_GEMINI_ENABLED=false`, `GEMINI_API_KEY` not configured, `$0.00` spent)  
**Purpose:** Step-by-step preparation guide for safely configuring Google Gemini as Viewora's structured analytical AI engine using Viewora's existing AI architecture — **without activating paid requests until owner approval**.

---

## 1. Official Registration & API Key Provisioning

- **Official Google AI Studio Portal:** https://aistudio.google.com/
- **API Keys Dashboard:** https://aistudio.google.com/apikey
- **Official Gemini API Documentation & Pricing:** https://ai.google.dev/gemini-api/docs and https://ai.google.dev/gemini-api/docs/pricing

### Required Credentials
- **Single Server-Side API Key:** `GEMINI_API_KEY`
- Store strictly in **Vercel Production Environment Variables** as a **Sensitive / Secret** variable (`Production` scope only).
- **Never** prefix with `NEXT_PUBLIC_`, never commit to Git, never paste into client-side bundles, and never expose in logs or URLs.

---

## 2. Exact Environment Variable Names (Verified Against Source Code)

Verified directly against [env.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/env.ts) and [catalog.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/integrations/catalog.ts):

| Environment Variable | Type | Codebase Default | Recommended Initial Pilot Value | Notes |
| :--- | :--- | :--- | :--- | :--- |
| `PROVIDER_GEMINI_ENABLED` | Config | `'false'` | **`false`** (keep disabled during setup) | Master server-side activation flag |
| `GEMINI_API_KEY` | **Secret** | `''` | *(Owner-provisioned AI Studio key)* | Legacy alias `AI_PROVIDER_API_KEY` also read in [env.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/env.ts#L104); prefer `GEMINI_API_KEY` |
| `GEMINI_MODEL` | Config | `'gemini-2.5-flash'` | **`gemini-2.5-flash-lite`** *(lowest cost)* or **`gemini-2.5-flash`** *(balanced)* | Legacy alias `AI_PROVIDER_MODEL` also supported |
| `AI_DAILY_BUDGET_USD` | Config | `10` | **`1`** (strict pilot cap) | Enforced atomically in PostgreSQL (`reserveDistributedApiBudget`) |
| `AI_MONTHLY_BUDGET_USD` | Config | `150` | **`10`** (strict pilot cap) | Enforced atomically alongside `API_MONTHLY_COST_CAP_USD` |

> **Feature Flag Gate:** Even if `PROVIDER_GEMINI_ENABLED=true`, `/api/ai/report` also checks the Super Admin PostgreSQL feature flag `ai_insights_enabled` ([report/route.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/app/api/ai/report/route.ts#L56)).

---

## 3. Supported Model Configuration & Recommended Low-Cost Model

Viewora's AI engine ([studio.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/ai/studio.ts) & [gemini.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/ai/gemini.ts)) calls the Gemini REST API (`generativelanguage.googleapis.com/v1beta/models/{GEMINI_MODEL}:generateContent`) with `responseMimeType: "application/json"` and `temperature: 0.2`.

- **Recommended Lowest-Cost Production Model:** `gemini-2.5-flash-lite` — ultra-low token cost and fast latency for structured JSON summaries over compact workspace metrics (`<= 8,000` input chars, `700–1,200` max output tokens).
- **Default Balanced Model (Codebase Default):** `gemini-2.5-flash` — strong structured reasoning across all 12 capabilities in `AI_CAPABILITY_CATALOG` (`$0.0025–$0.0048` estimated per capability call).
- **Supported AI Capabilities (12 in [studio.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/ai/studio.ts#L43-L188)):**
  1. `profile_intelligence_summary`
  2. `competitor_research_summary`
  3. `engagement_analysis`
  4. `historical_growth_analysis`
  5. `content_strategy_recommendations`
  6. `bio_optimization`
  7. `caption_assistance`
  8. `hashtag_research_assistance`
  9. `influencer_research_summary`
  10. `campaign_planning_assistance`
  11. `executive_report_summary`
  12. `agency_client_recommendations`

---

## 4. Spending Limits & Membership AI Quotas

### 4.1 Hard Spending Limits (Lowest-Applicable Precedence)
- **PostgreSQL Atomic Budget Guard:** `reserveDistributedApiBudget({ providerId: 'gemini_ai', ... })` ([distributed-store.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/integrations/distributed-store.ts)) enforces `min(API_DAILY_COST_CAP_USD, AI_DAILY_BUDGET_USD, cost_budgets['provider:gemini_ai'])` and `min(API_MONTHLY_COST_CAP_USD, AI_MONTHLY_BUDGET_USD, cost_budgets['provider:gemini_ai'])` under `pg_advisory_xact_lock`.
- **Transparent Fallback:** Whenever `PROVIDER_GEMINI_ENABLED=false`, budget is exhausted, or `dataClass === 'demo'`, Viewora automatically returns a **clearly labeled `template_generated` / `template_fallback` report** (`$0.00` spent) and **never** claims deterministic output is AI-generated.

### 4.2 Atomic Membership AI Quotas (PostgreSQL `pg_advisory_xact_lock`)
Enforced per customer in `reserveAtomicAiMonthlyQuota()` ([studio.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/ai/studio.ts#L282-L360)) against `ai_usage_records` and `ai_reports` under user RLS context:

| Membership Tier | Monthly AI Report Quota | Entitlement Rule |
| :--- | :---: | :--- |
| **Free** | `0` (Disabled) | `AI_NOT_INCLUDED` (`HTTP 403`) |
| **Starter** | `3 / month` | `ai_profile_reports` |
| **Premium** | `15 / month` | `ai_profile_reports` |
| **Pro** | `50 / month` | `ai_profile_reports` |
| **Agency** | `150 / month` | `ai_profile_reports` |

---

## 5. Zero-Cost Read-Only Connection Verification

Google Gemini's official REST API supports a **$0 read-only metadata check** (zero token generation, zero charges):
- **Endpoint:** `GET https://generativelanguage.googleapis.com/v1beta/models/{GEMINI_MODEL}` (or `GET .../v1beta/models`)
- **Authentication Header:** `x-goog-api-key: <GEMINI_API_KEY>` (never in query string!)
- **Recommended Implementation (Next Step Before Activation):** Add a dedicated `verifyGeminiReadOnlyConnection()` action in the Super Admin Console mirroring Apify's `$0` verifier — persisting sanitized verification status, latency, model availability, and audit log in PostgreSQL `system_settings` while keeping `PROVIDER_GEMINI_ENABLED=false`.

---

## 6. Super Admin Monitoring & Emergency Shutdown

- **Integration Center:** `gemini_ai` is already registered in [catalog.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/integrations/catalog.ts#L187-L217) with a 10-point commercial/security approval checklist (`provider_activation_approvals_v1`).
- **Durable Kill Switches:** Global (`global_api`) and provider-specific (`provider:gemini_ai`) kill switches in PostgreSQL `cost_budgets` immediately halt live Gemini execution across all Vercel serverless instances.
- **Privacy-Safe Usage Telemetry:** Super Admin sees aggregate `aiReports30d` counters (`loadAdminCustomerUsageSummary()`) and `api_usage_logs` status/latency — **never** private customer research notes or AI conversation contents.

---

## 7. Security, Data Privacy, Retention & Pre-Activation Hardening

### 7.1 Prompt-Injection Protection (Already Built)
- **Strict Data Isolation Envelope:** [gemini.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/ai/gemini.ts#L101-L125) wraps untrusted Instagram bios and captions inside `<UNTRUSTED_PROFILE_DATA>...</UNTRUSTED_PROFILE_DATA>` with explicit system rules forbidding instruction overrides and metric fabrication.
- **Pre-Prompt Sanitization & Detection:** [studio.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/ai/studio.ts#L232-L275) runs `sanitizeUntrustedAiContext()` (redacting secrets/PII, neutralizing `ignore previous instructions`, `<system>`, `<script>`, and secret-exfiltration attempts) and `detectUnsupportedClaims()` (flagging private DM/stalker/guaranteed-ROI hallucinations).

### 7.2 Structured Response Validation (Already Built)
- [gemini.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/ai/gemini.ts#L18-L23) enforces strict Zod validation (`structuredAiReportSchema`: `executiveSummary`, `keyFindings`, `recommendations`, `dataLimitations`) over `responseMimeType: "application/json"`; invalid JSON or schema failures fall back safely without exposing malformed outputs.
- [studio.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/ai/studio.ts#L204-L210) defines `aiStructuredOutputSchema` (`summary`, `findings`, `recommendations`, `methodologyNote`, `unavailableFields`) with mandatory `requiresHumanReview: true`.

### 7.3 Data Privacy & Retention Requirements
- **Private Notes Opt-In Only:** Customer private notes are excluded by default (`allowPrivateNotesInContext: false`).
- **Paid API Tier Data Policy:** Before sending commercial customer workspace context to Google Gemini, verify whether your Google AI Studio / Cloud project is on the **Paid API tier** (where Google does **not** use prompts/responses to train models under Gemini API Paid Terms) vs. the Free AI Studio tier (where prompts may be reviewed/used to improve Google products — **do not send private customer data on the Free tier**).
- **Privacy Notice Alignment:** Update Viewora's Privacy Policy to disclose Google as an optional AI sub-processor prior to enabling `PROVIDER_GEMINI_ENABLED=true`.

### 7.4 Mandatory Code Hardening Recommended Before Enabling `PROVIDER_GEMINI_ENABLED=true`
1. **Header Auth Transport:** Update [gemini.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/ai/gemini.ts#L148-L154) to send `x-goog-api-key` in request headers instead of `?key=...` in the URL query string.
2. **Gateway & Distributed Budget Wiring:** Route `generateAiProfileReport()` and `executeAiStudioCapability()` live calls through `defaultApiGateway.execute({ providerId: 'gemini_ai', ... })` + `validateOutboundProviderUrl()` so Gemini inherits atomic PostgreSQL spend reservation, settlement/refund, SSRF protection, and circuit breaker automatically.
3. **Zero-Cost Verifier:** Add `$0` read-only `GET /v1beta/models/{GEMINI_MODEL}` verification persisted in PostgreSQL `system_settings`.
