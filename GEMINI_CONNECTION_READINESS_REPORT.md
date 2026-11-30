# VIEWORA — GEMINI CONNECTION READINESS REPORT

**Date:** 30 November 2026  
**Production URL:** https://instagram1-beta.vercel.app  
**Active Deployment:** `dpl_z7N1tq7AZKrfDJFLuZ6mCzvEsFzs` (`READY`)  
**Current Persisted Verification State in Neon PostgreSQL:** `unverified` (`gemini_connection_verification_v1 = null` — awaiting owner authenticated click; **zero fabricated test results**)

---

## 1. Read-Only `$0` Verification Architecture (Task 2)

Implemented in [gemini.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/ai/gemini.ts) (`verifyGeminiReadOnlyConnection`) and [gemini.repo.ts](file:///c:/Users/Scorpio/Videos/Instagram/src/lib/db/repositories/gemini.repo.ts):

- **Endpoints Queried (Strictly Read-Only, `$0`, Zero Content Generation):**
  1. `GET https://generativelanguage.googleapis.com/v1beta/models?pageSize=50` — authenticates the API key and lists available `generateContent`-capable Gemini models on the project.
  2. `GET https://generativelanguage.googleapis.com/v1beta/models/{GEMINI_MODEL}` — retrieves selected model display name, version, `inputTokenLimit`, `outputTokenLimit`, and `supportedGenerationMethods`.
- **Transport & Security Controls:**
  - Strictly `x-goog-api-key` HTTP header (never `?key=...` in URLs).
  - SSRF host allowlist validation (`generativelanguage.googleapis.com` only via `validateOutboundProviderUrl('gemini_ai', ...)`).
  - Bounded JSON response reader (`readBoundedResponseJson`, max 1 MB) + strict Zod schema validation (`geminiModelMetaSchema`, `geminiModelListSchema`).
  - Works even while `PROVIDER_GEMINI_ENABLED=false`.
  - **NEVER** invokes `:generateContent` (`contentGenerationsStarted: 0` hardcoded invariant).
  - All error messages and notes pass through `redactSecretsAndPii()`, stripping any accidental `AIza...` key substring.

---

## 2. Neon PostgreSQL Persistence & Immutable Audit Logging

- **Storage Table & Key:** `public.system_settings` → `key = 'gemini_connection_verification_v1'` (accessible to restricted `viewora_app` runtime role; zero schema migration required).
- **Persisted Sanitized Fields:** `status`, `lastVerifiedAt`, `lastSuccessfulVerificationAt`, `lastFailedVerificationAt`, `verificationLatencyMs`, `readOnlyVerificationCount`, `apiKeyValid`, `configuredModel`, `modelDisplayName`, `modelVersion`, `modelAccessible`, `inputTokenLimit`, `outputTokenLimit`, `supportedGenerationMethods`, `availableModels` (up to 24 IDs), `verificationHistory` (last 10 checks), `contentGenerationsStarted: 0`, `storageBackend: 'postgresql'`.
- **Zero Secrets Stored:** Raw `GEMINI_API_KEY` is never persisted or returned.
- **Immutable Audit Event:** Executing `POST /api/admin/actions` (`type: "verify_gemini_connection"`) records `admin.gemini_connection.verified_readonly` in `public.audit_logs` with `actorId`, `actorEmail`, `status`, `configuredModel`, `availableModelCount`, `verificationLatencyMs`, `storageBackend`, and `contentGenerationsStarted: 0`.
- **RBAC Verified Live:**
  - Unauthenticated `POST /api/admin/actions` (`verify_gemini_connection`) → **HTTP `401`** (`Authentication required.`).
  - Cross-origin `POST /api/admin/actions` (`verify_gemini_connection`) → **HTTP `403`** (`Cross-origin request rejected.`).

---

## 3. Exact Owner Steps to Execute Live `$0` Connection Verification

Because authenticated Super Admin verification requires your live session, follow these exact steps:

1. Open **https://instagram1-beta.vercel.app/en/admin** and sign in with your Super Admin account.
2. Navigate to the **Integrations** tab and scroll to **Google Gemini AI — Management & Budget Control Panel**.
3. Confirm initial badges show **`CONFIGURED — DISABLED`**, **`PROVIDER_GEMINI_ENABLED=false`**, and masked key **`AIza***`**.
4. Click **`Verify Read-Only Connection ($0)`**.
5. Verify the response updates live to:
   - **`CONNECTION: VERIFIED`** and **`CONFIGURED — DISABLED`**
   - **`STORAGE: PostgreSQL`**
   - **Selected Model Metadata** (`displayName`, input/output token limits) and **Available Gemini Models** chips populated
   - **Read-Only Checks (`$0`): `1`**, **Live Generations: `0`**, **Tokens: `0 in · 0 out`**
   - **Persistent PostgreSQL Verification History** displays entry #1 with timestamp, latency, and model count
   - Immutable **`admin.gemini_connection.verified_readonly`** event appears in the Audit Log tab
6. **Hard-reload the page (`Ctrl+Shift+R`)** and confirm all verified metadata and history persist identically from Neon PostgreSQL across serverless instances.
