import { createHash, timingSafeEqual } from 'crypto';
import { z } from 'zod';
import { getEnv } from '@/lib/env';
import {
  checkProviderCredentials,
  defaultApiGateway,
  evaluateBudgetUtilization,
  isProviderEffectivelyEnabled,
  readBoundedResponseJson,
  reconcileApiSpendReservation,
  redactSecretsAndPii,
  validateOutboundProviderUrl,
} from '@/lib/integrations';
import { normalizeInstagramInput } from '@/lib/instagram/normalize';
import type {
  InstagramDataProvider,
  ProviderHealth,
  ProviderResponse,
  PublicPostSample,
  PublicProfileData,
  StoryAvailabilityData,
} from './types';

export const APIFY_PROVIDER_ID = 'apify_public_instagram' as const;
export const APIFY_API_BASE_URL = 'https://api.apify.com/v2';

export type ApifyActorId =
  | 'apify/instagram-profile-scraper'
  | 'apify/instagram-post-scraper'
  | 'apify/instagram-reel-scraper'
  | 'apify/instagram-hashtag-scraper'
  | 'apify/instagram-search-scraper';

export interface ApifyApprovedActorSpec {
  actorId: ApifyActorId;
  /** URL-safe Apify REST v2 actor slug (`owner~name`) */
  apiSlug: string;
  displayName: string;
  tier: 'core_minimum' | 'optional_expansion';
  maintainedBy: 'Apify';
  enabledByDefault: false;
  legalAuthorizationStatus: 'pending_legal_review';
  estimatedUsdPer1000Results: {
    freeTier: number;
    paidTierLow: number;
  };
  defaultMaxResults: number;
  hardMaxResults: number;
  hardMaxCostPerRunUsd: number;
  mappedFeatures: string[];
  unsupportedOrMissing: string[];
}

/**
 * Strict server-side allowlist of Apify-maintained Actors evaluated for Viewora.
 *
 * Minimum recommended core set (3 Actors):
 *   1. apify/instagram-profile-scraper  (Public profile + latest ~12 posts)
 *   2. apify/instagram-reel-scraper     (Reels plays/views/audio analytics)
 *   3. apify/instagram-hashtag-scraper  (Hashtag research & volume discovery)
 *
 * Optional controlled expansion (2 Actors):
 *   4. apify/instagram-post-scraper     (Extended >12 post history sample)
 *   5. apify/instagram-search-scraper   (Public keyword/account discovery)
 *
 * Deliberately excluded from allowlist:
 *   - apify/instagram-scraper (overlapping omnibus; higher per-result cost than specialized Actors)
 *   - apify/instagram-comment-scraper (high third-party PII / GDPR risk; deferred)
 *   - apify/facebook-ads-scraper & apify/google-search-scraper (non-Instagram scope)
 */
export const APIFY_APPROVED_ACTORS: Record<ApifyActorId, ApifyApprovedActorSpec> = {
  'apify/instagram-profile-scraper': {
    actorId: 'apify/instagram-profile-scraper',
    apiSlug: 'apify~instagram-profile-scraper',
    displayName: 'Instagram Profile Scraper',
    tier: 'core_minimum',
    maintainedBy: 'Apify',
    enabledByDefault: false,
    legalAuthorizationStatus: 'pending_legal_review',
    estimatedUsdPer1000Results: { freeTier: 2.6, paidTierLow: 1.6 },
    defaultMaxResults: 1,
    hardMaxResults: 20,
    hardMaxCostPerRunUsd: 0.25,
    mappedFeatures: [
      'Public Instagram Viewer',
      'Profile Analyzer',
      'Bio Analyzer',
      'Engagement Calculator',
      'Competitor Intelligence',
      'Influencer Analysis',
      'Research Workspace Pro',
      'Historical Analytics (via recorded observations)',
      'Report Builder',
    ],
    unsupportedOrMissing: [
      'Private accounts (strictly blocked)',
      'Instagram Stories & Story views',
      'Reach, Impressions, Saves, Profile Visits',
      'Audience demographics (age/gender/country)',
      'Historical follower growth prior to first Viewora observation',
    ],
  },
  'apify/instagram-reel-scraper': {
    actorId: 'apify/instagram-reel-scraper',
    apiSlug: 'apify~instagram-reel-scraper',
    displayName: 'Instagram Reel Scraper',
    tier: 'core_minimum',
    maintainedBy: 'Apify',
    enabledByDefault: false,
    legalAuthorizationStatus: 'pending_legal_review',
    estimatedUsdPer1000Results: { freeTier: 1.0, paidTierLow: 0.5 },
    defaultMaxResults: 12,
    hardMaxResults: 50,
    hardMaxCostPerRunUsd: 0.25,
    mappedFeatures: ['Reels Analytics', 'Post Analyzer', 'Competitor Intelligence', 'Report Builder'],
    unsupportedOrMissing: [
      'Watch time / retention curve / completion rate',
      'Saves & Shares breakdown for non-owned accounts',
      'Video binary redistribution (metadata-only display)',
    ],
  },
  'apify/instagram-hashtag-scraper': {
    actorId: 'apify/instagram-hashtag-scraper',
    apiSlug: 'apify~instagram-hashtag-scraper',
    displayName: 'Instagram Hashtag Scraper',
    tier: 'core_minimum',
    maintainedBy: 'Apify',
    enabledByDefault: false,
    legalAuthorizationStatus: 'pending_legal_review',
    estimatedUsdPer1000Results: { freeTier: 2.7, paidTierLow: 1.5 },
    defaultMaxResults: 20,
    hardMaxResults: 50,
    hardMaxCostPerRunUsd: 0.3,
    mappedFeatures: ['Hashtag Research', 'Research Workspace Pro'],
    unsupportedOrMissing: [
      'Real-time hashtag impression velocity',
      'Restricted/banned hashtag internal Instagram flags',
    ],
  },
  'apify/instagram-post-scraper': {
    actorId: 'apify/instagram-post-scraper',
    apiSlug: 'apify~instagram-post-scraper',
    displayName: 'Instagram Post Scraper',
    tier: 'optional_expansion',
    maintainedBy: 'Apify',
    enabledByDefault: false,
    legalAuthorizationStatus: 'pending_legal_review',
    estimatedUsdPer1000Results: { freeTier: 1.0, paidTierLow: 0.35 },
    defaultMaxResults: 20,
    hardMaxResults: 50,
    hardMaxCostPerRunUsd: 0.25,
    mappedFeatures: ['Post Analyzer', 'Engagement Calculator', 'Influencer Analysis'],
    unsupportedOrMissing: [
      'Private post media',
      'Reach, Impressions, Saves',
      'Unauthorized image/video re-hosting',
    ],
  },
  'apify/instagram-search-scraper': {
    actorId: 'apify/instagram-search-scraper',
    apiSlug: 'apify~instagram-search-scraper',
    displayName: 'Instagram Search Scraper',
    tier: 'optional_expansion',
    maintainedBy: 'Apify',
    enabledByDefault: false,
    legalAuthorizationStatus: 'pending_legal_review',
    estimatedUsdPer1000Results: { freeTier: 2.7, paidTierLow: 1.5 },
    defaultMaxResults: 15,
    hardMaxResults: 30,
    hardMaxCostPerRunUsd: 0.25,
    mappedFeatures: ['Public Instagram Viewer (Discovery)', 'Hashtag Research', 'Influencer Analysis'],
    unsupportedOrMissing: ['Private account discovery', 'Email/phone contact harvesting'],
  },
};

// --- Zod Response Validation Schemas ------------------------------------------

const apifyRunDataSchema = z.object({
  id: z.string().min(1),
  status: z.enum([
    'READY',
    'RUNNING',
    'SUCCEEDED',
    'FAILED',
    'TIMING-OUT',
    'TIMED-OUT',
    'ABORTING',
    'ABORTED',
  ]),
  defaultDatasetId: z.string().optional().nullable(),
  usageTotalUsd: z.number().nonnegative().optional().nullable(),
  startedAt: z.string().optional().nullable(),
  finishedAt: z.string().optional().nullable(),
});

const apifyRunEnvelopeSchema = z.object({
  data: apifyRunDataSchema,
});

const apifyLatestPostSchema = z.object({
  id: z.union([z.string(), z.number()]).optional(),
  shortCode: z.string().optional(),
  type: z.string().optional(),
  caption: z.string().optional().nullable(),
  likesCount: z.number().optional().nullable(),
  commentsCount: z.number().optional().nullable(),
  videoViewCount: z.number().optional().nullable(),
  videoPlayCount: z.number().optional().nullable(),
  timestamp: z.string().optional().nullable(),
  hashtags: z.array(z.string()).optional().nullable(),
});

export const apifyProfileItemSchema = z.object({
  username: z.string().min(1),
  fullName: z.string().optional().nullable(),
  biography: z.string().optional().nullable(),
  externalUrl: z.string().optional().nullable(),
  followersCount: z.number().nonnegative().optional().nullable(),
  followsCount: z.number().nonnegative().optional().nullable(),
  postsCount: z.number().nonnegative().optional().nullable(),
  verified: z.boolean().optional().nullable(),
  isBusinessAccount: z.boolean().optional().nullable(),
  businessCategoryName: z.string().optional().nullable(),
  private: z.boolean().optional().nullable(),
  latestPosts: z.array(apifyLatestPostSchema).optional().nullable(),
});

export const apifyProfileDatasetSchema = z.array(apifyProfileItemSchema);

export const apifyReelItemSchema = z.object({
  id: z.union([z.string(), z.number()]).optional(),
  shortCode: z.string().optional(),
  caption: z.string().optional().nullable(),
  likesCount: z.number().optional().nullable(),
  commentsCount: z.number().optional().nullable(),
  videoPlayCount: z.number().optional().nullable(),
  videoViewCount: z.number().optional().nullable(),
  videoDuration: z.number().optional().nullable(),
  timestamp: z.string().optional().nullable(),
  musicInfo: z
    .object({
      artist_name: z.string().optional().nullable(),
      song_name: z.string().optional().nullable(),
    })
    .optional()
    .nullable(),
  hashtags: z.array(z.string()).optional().nullable(),
});

export const apifyHashtagItemSchema = z.object({
  id: z.union([z.string(), z.number()]).optional(),
  shortCode: z.string().optional(),
  caption: z.string().optional().nullable(),
  likesCount: z.number().optional().nullable(),
  commentsCount: z.number().optional().nullable(),
  timestamp: z.string().optional().nullable(),
  hashtags: z.array(z.string()).optional().nullable(),
});

export type ApifyProfileItem = z.infer<typeof apifyProfileItemSchema>;

// --- Process-Local Apify Runtime Telemetry ------------------------------------

export interface ApifyActorTelemetry {
  actorRuns: number;
  succeededRuns: number;
  failedRuns: number;
  resultsReceived: number;
  estimatedCostUsd: number;
  confirmedCostUsd: number;
  lastRunAt: string | null;
}

export interface ApifyRuntimeMetrics {
  scope: 'process_local_not_globally_aggregated';
  apiRequests: number;
  actorRuns: number;
  succeededRuns: number;
  failedRuns: number;
  resultsReceived: number;
  cacheHits: number;
  cacheMisses: number;
  estimatedCostUsd: number;
  confirmedCostUsd: number;
  dailyEstimatedSpentUsd: number;
  monthlyEstimatedSpentUsd: number;
  dailyConfirmedSpentUsd: number;
  monthlyConfirmedSpentUsd: number;
  lastRunAt: string | null;
  perActor: Record<ApifyActorId, ApifyActorTelemetry>;
}

export interface ApifyConnectionVerificationResult {
  ok: boolean;
  status: 'unverified' | 'verified' | 'failed';
  checkedAt: string | null;
  tokenValid: boolean;
  planId: string | null;
  monthlyUsageUsd: number | null;
  maxMonthlyUsageUsd: number | null;
  remainingAllowanceUsd: number | null;
  maxConcurrentRuns: number | null;
  dataRetentionDays: number | null;
  approvedActorId: ApifyActorId;
  approvedActorAccessible: boolean;
  actorRunsStarted: 0;
  note: string;
}

export interface ApifyAdminManagementSnapshot {
  providerId: typeof APIFY_PROVIDER_ID;
  readinessState:
    | 'configured_disabled'
    | 'disabled_by_flag'
    | 'unconfigured'
    | 'enabled_ready'
    | 'kill_switched';
  readinessLabel: string;
  activationFlagEnvVar: 'PROVIDER_APIFY_ENABLED';
  flagEnabled: boolean;
  credentialsConfigured: boolean;
  maskedCredentialStatus: string;
  webhookSecretConfigured: boolean;
  emergencyKillSwitchActive: boolean;
  connectionVerification: ApifyConnectionVerificationResult;
  limits: {
    dailyBudgetUsd: number;
    monthlyBudgetUsd: number;
    maxCostPerRunUsd: number;
    maxResultsPerRun: number;
    pollIntervalMs: number;
    maxRunWaitMs: number;
  };
  budgetUtilization: {
    daily: ReturnType<typeof evaluateBudgetUtilization>;
    monthly: ReturnType<typeof evaluateBudgetUtilization>;
  };
  cachePerformance: {
    hits: number;
    misses: number;
    hitRatePercent: number;
    ttlSeconds: number;
  };
  metrics: ApifyRuntimeMetrics;
  approvedActors: ApifyApprovedActorSpec[];
  complianceNotice: string;
}

declare global {
  var __vieworaApifyMetrics: ApifyRuntimeMetrics | undefined;
  var __vieworaApifyConnectionStatus: ApifyConnectionVerificationResult | undefined;
  var __vieworaApifyWebhookSeenIds: Set<string> | undefined;
}

export function getApifyWebhookSeenSet(): Set<string> {
  if (!globalThis.__vieworaApifyWebhookSeenIds) {
    globalThis.__vieworaApifyWebhookSeenIds = new Set<string>();
  }
  return globalThis.__vieworaApifyWebhookSeenIds;
}

export function resetApifyWebhookReplayCacheForTests(): void {
  globalThis.__vieworaApifyWebhookSeenIds = undefined;
}

function getDefaultConnectionStatus(): ApifyConnectionVerificationResult {
  return {
    ok: false,
    status: 'unverified',
    checkedAt: null,
    tokenValid: false,
    planId: null,
    monthlyUsageUsd: null,
    maxMonthlyUsageUsd: null,
    remainingAllowanceUsd: null,
    maxConcurrentRuns: null,
    dataRetentionDays: null,
    approvedActorId: 'apify/instagram-profile-scraper',
    approvedActorAccessible: false,
    actorRunsStarted: 0,
    note: 'Read-only server-side verification has not been executed in this process yet.',
  };
}

export function getLastApifyConnectionVerification(): ApifyConnectionVerificationResult {
  return globalThis.__vieworaApifyConnectionStatus
    ? { ...globalThis.__vieworaApifyConnectionStatus }
    : getDefaultConnectionStatus();
}

function createEmptyActorTelemetry(): ApifyActorTelemetry {
  return {
    actorRuns: 0,
    succeededRuns: 0,
    failedRuns: 0,
    resultsReceived: 0,
    estimatedCostUsd: 0,
    confirmedCostUsd: 0,
    lastRunAt: null,
  };
}

function getApifyMetricsState(): ApifyRuntimeMetrics {
  if (!globalThis.__vieworaApifyMetrics) {
    globalThis.__vieworaApifyMetrics = {
      scope: 'process_local_not_globally_aggregated',
      apiRequests: 0,
      actorRuns: 0,
      succeededRuns: 0,
      failedRuns: 0,
      resultsReceived: 0,
      cacheHits: 0,
      cacheMisses: 0,
      estimatedCostUsd: 0,
      confirmedCostUsd: 0,
      dailyEstimatedSpentUsd: 0,
      monthlyEstimatedSpentUsd: 0,
      dailyConfirmedSpentUsd: 0,
      monthlyConfirmedSpentUsd: 0,
      lastRunAt: null,
      perActor: {
        'apify/instagram-profile-scraper': createEmptyActorTelemetry(),
        'apify/instagram-reel-scraper': createEmptyActorTelemetry(),
        'apify/instagram-hashtag-scraper': createEmptyActorTelemetry(),
        'apify/instagram-post-scraper': createEmptyActorTelemetry(),
        'apify/instagram-search-scraper': createEmptyActorTelemetry(),
      },
    };
  }
  return globalThis.__vieworaApifyMetrics;
}

export function resetApifyMetricsForTests(): void {
  globalThis.__vieworaApifyMetrics = undefined;
  globalThis.__vieworaApifyConnectionStatus = undefined;
}

const apifyUserMeSchema = z.object({
  data: z.object({
    id: z.string().min(1),
    username: z.string().optional(),
    plan: z
      .object({
        id: z.string().optional(),
        description: z.string().optional(),
      })
      .optional()
      .nullable(),
  }),
});

const apifyUserLimitsSchema = z.object({
  data: z.object({
    limits: z
      .object({
        maxMonthlyUsageUsd: z.number().nonnegative().optional().nullable(),
        maxConcurrentActorJobs: z.number().nonnegative().optional().nullable(),
        dataRetentionDays: z.number().nonnegative().optional().nullable(),
      })
      .optional()
      .nullable(),
    current: z
      .object({
        monthlyUsageUsd: z.number().nonnegative().optional().nullable(),
      })
      .optional()
      .nullable(),
  }),
});

const apifyActorMetaSchema = z.object({
  data: z.object({
    id: z.string().min(1),
    name: z.string().min(1),
    username: z.string().optional(),
  }),
});

/**
 * Executes a strictly READ-ONLY ($0 cost, zero Actor runs) server-side verification
 * against official Apify REST API v2 endpoints using `Authorization: Bearer`:
 *   1. GET /v2/users/me
 *   2. GET /v2/users/me/limits
 *   3. GET /v2/acts/apify~instagram-profile-scraper
 *
 * Works even while `PROVIDER_APIFY_ENABLED=false` so administrators can validate
 * token validity, plan limits, and approved Actor accessibility BEFORE enabling runs.
 * NEVER starts an Actor run, NEVER spends credits, and NEVER exposes APIFY_API_TOKEN.
 */
export async function verifyApifyReadOnlyConnection(options?: {
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}): Promise<ApifyConnectionVerificationResult> {
  const checkedAt = new Date().toISOString();
  const env = getEnv();
  const token = (env.APIFY_API_TOKEN || '').trim();
  const fetchFn = options?.fetchImpl ?? fetch;
  const timeoutMs = Math.max(2000, Math.min(options?.timeoutMs ?? 8000, 15000));

  if (!token || /^(your_|replace_me|placeholder|changeme|example)/i.test(token)) {
    const unconf: ApifyConnectionVerificationResult = {
      ...getDefaultConnectionStatus(),
      status: 'failed',
      checkedAt,
      note: 'APIFY_API_TOKEN is missing or contains a placeholder value.',
    };
    globalThis.__vieworaApifyConnectionStatus = unconf;
    return unconf;
  }

  const urls = {
    me: `${APIFY_API_BASE_URL}/users/me`,
    limits: `${APIFY_API_BASE_URL}/users/me/limits`,
    actor: `${APIFY_API_BASE_URL}/acts/${APIFY_APPROVED_ACTORS['apify/instagram-profile-scraper'].apiSlug}`,
  };

  for (const url of Object.values(urls)) {
    const ssrf = validateOutboundProviderUrl(APIFY_PROVIDER_ID, url);
    if (!ssrf.ok) {
      const blocked: ApifyConnectionVerificationResult = {
        ...getDefaultConnectionStatus(),
        status: 'failed',
        checkedAt,
        note: ssrf.error,
      };
      globalThis.__vieworaApifyConnectionStatus = blocked;
      return blocked;
    }
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const authHeaders = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/json',
  };

  try {
    const [meRes, limitsRes, actorRes] = await Promise.all([
      fetchFn(urls.me, { method: 'GET', headers: authHeaders, signal: controller.signal }),
      fetchFn(urls.limits, { method: 'GET', headers: authHeaders, signal: controller.signal }),
      fetchFn(urls.actor, { method: 'GET', headers: authHeaders, signal: controller.signal }),
    ]);
    clearTimeout(timer);

    if (
      meRes.status === 401 ||
      meRes.status === 403 ||
      limitsRes.status === 401 ||
      limitsRes.status === 403
    ) {
      const authFailed: ApifyConnectionVerificationResult = {
        ...getDefaultConnectionStatus(),
        status: 'failed',
        checkedAt,
        note: `Apify rejected APIFY_API_TOKEN (HTTP ${meRes.status}/${limitsRes.status}). Verify token validity and permissions.`,
      };
      globalThis.__vieworaApifyConnectionStatus = authFailed;
      return authFailed;
    }

    if (!meRes.ok || !limitsRes.ok) {
      const errRes: ApifyConnectionVerificationResult = {
        ...getDefaultConnectionStatus(),
        status: 'failed',
        checkedAt,
        note: `Read-only Apify check failed (users/me HTTP ${meRes.status}, limits HTTP ${limitsRes.status}).`,
      };
      globalThis.__vieworaApifyConnectionStatus = errRes;
      return errRes;
    }

    const [meJson, limitsJson, actorJson] = await Promise.all([
      readBoundedResponseJson(meRes),
      readBoundedResponseJson(limitsRes),
      actorRes.ok
        ? readBoundedResponseJson(actorRes)
        : Promise.resolve({ ok: false as const, error: `HTTP ${actorRes.status}` }),
    ]);

    if (!meJson.ok || !limitsJson.ok) {
      const parseFail: ApifyConnectionVerificationResult = {
        ...getDefaultConnectionStatus(),
        status: 'failed',
        checkedAt,
        note: 'Apify read-only response failed bounded JSON parsing.',
      };
      globalThis.__vieworaApifyConnectionStatus = parseFail;
      return parseFail;
    }

    const parsedMe = apifyUserMeSchema.safeParse(meJson.data);
    const parsedLimits = apifyUserLimitsSchema.safeParse(limitsJson.data);
    const parsedActor = actorJson.ok ? apifyActorMetaSchema.safeParse(actorJson.data) : null;

    if (!parsedMe.success || !parsedLimits.success) {
      const schemaFail: ApifyConnectionVerificationResult = {
        ...getDefaultConnectionStatus(),
        status: 'failed',
        checkedAt,
        note: 'Apify read-only response failed strict Zod schema validation.',
      };
      globalThis.__vieworaApifyConnectionStatus = schemaFail;
      return schemaFail;
    }

    const monthlyUsageUsd = parsedLimits.data.data.current?.monthlyUsageUsd ?? null;
    const maxMonthlyUsageUsd = parsedLimits.data.data.limits?.maxMonthlyUsageUsd ?? null;
    const remainingAllowanceUsd =
      typeof monthlyUsageUsd === 'number' && typeof maxMonthlyUsageUsd === 'number'
        ? Number(Math.max(0, maxMonthlyUsageUsd - monthlyUsageUsd).toFixed(4))
        : null;

    const verified: ApifyConnectionVerificationResult = {
      ok: true,
      status: 'verified',
      checkedAt,
      tokenValid: true,
      planId: parsedMe.data.data.plan?.id ?? null,
      monthlyUsageUsd,
      maxMonthlyUsageUsd,
      remainingAllowanceUsd,
      maxConcurrentRuns: parsedLimits.data.data.limits?.maxConcurrentActorJobs ?? null,
      dataRetentionDays: parsedLimits.data.data.limits?.dataRetentionDays ?? null,
      approvedActorId: 'apify/instagram-profile-scraper',
      approvedActorAccessible: Boolean(parsedActor?.success),
      actorRunsStarted: 0,
      note: Boolean(parsedActor?.success)
        ? 'Read-only Bearer authentication, account limits, and apify/instagram-profile-scraper metadata verified ($0 spent).'
        : 'Token and limits verified ($0 spent), but apify/instagram-profile-scraper metadata check returned non-200.',
    };
    globalThis.__vieworaApifyConnectionStatus = verified;
    return verified;
  } catch (err) {
    clearTimeout(timer);
    const netFail: ApifyConnectionVerificationResult = {
      ...getDefaultConnectionStatus(),
      status: 'failed',
      checkedAt,
      note: redactSecretsAndPii(
        err instanceof Error
          ? `Read-only Apify connection error: ${err.message}`
          : 'Network error reaching api.apify.com.'
      ),
    };
    globalThis.__vieworaApifyConnectionStatus = netFail;
    return netFail;
  }
}

/**
 * Returns a strictly masked credential status string safe for Super Admin UI.
 * NEVER exposes raw tokens or secret characters beyond a safe prefix/length indicator.
 */
export function getMaskedApifyTokenStatus(rawToken?: string): string {
  const token = (rawToken ?? getEnv().APIFY_API_TOKEN ?? '').trim();
  if (!token) return 'Not configured';
  if (/^(your_|replace_me|placeholder|changeme|example)/i.test(token)) {
    return 'Invalid placeholder detected';
  }
  const prefix = token.startsWith('apify_api_') ? 'apify_api_' : 'token_';
  return `${prefix}***…*** (configured, ${token.length} chars)`;
}

/**
 * Timing-safe verification of an incoming Apify webhook request.
 * Strictly requires header transport (`Authorization: Bearer <secret>` or
 * `x-apify-webhook-secret`). Rejects secrets placed in URL query strings.
 */
export function verifyApifyWebhookRequest(
  request: Pick<Request, 'headers' | 'url'>,
  secretOverride?: string
): boolean {
  const configured = (secretOverride ?? getEnv().APIFY_WEBHOOK_SECRET ?? '').trim();
  if (!configured || configured.length < 16) return false;

  try {
    const parsedUrl = new URL(request.url);
    if (
      parsedUrl.searchParams.has('secret') ||
      parsedUrl.searchParams.has('token') ||
      parsedUrl.searchParams.has('webhookSecret')
    ) {
      return false;
    }
  } catch {
    return false;
  }

  const authHeader = (request.headers.get('authorization') || '').trim();
  const bearer = authHeader.toLowerCase().startsWith('bearer ') ? authHeader.slice(7).trim() : '';
  const customHeader = (request.headers.get('x-apify-webhook-secret') || '').trim();
  const provided = bearer || customHeader;
  if (!provided) return false;

  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(configured, 'utf8');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function isApprovedApifyActor(actorId: string): actorId is ApifyActorId {
  return Object.prototype.hasOwnProperty.call(APIFY_APPROVED_ACTORS, actorId);
}

function clampActorRunCaps(
  spec: ApifyApprovedActorSpec,
  requestedMaxResults?: number,
  requestedMaxCostUsd?: number
): { maxResults: number; maxCostUsd: number; estimatedCostUsd: number } {
  const env = getEnv();
  const maxResults = Math.max(
    1,
    Math.min(
      requestedMaxResults ?? spec.defaultMaxResults,
      spec.hardMaxResults,
      env.APIFY_MAX_RESULTS_PER_RUN
    )
  );
  const maxCostUsd = Number(
    Math.max(
      0.01,
      Math.min(
        requestedMaxCostUsd ?? spec.hardMaxCostPerRunUsd,
        spec.hardMaxCostPerRunUsd,
        env.APIFY_MAX_COST_PER_RUN_USD
      )
    ).toFixed(4)
  );
  const estimatedCostUsd = Number(
    Math.min(maxCostUsd, (maxResults / 1000) * spec.estimatedUsdPer1000Results.freeTier).toFixed(6)
  );
  return { maxResults, maxCostUsd, estimatedCostUsd };
}

function mapApifyPostType(raw?: string): 'image' | 'carousel' | 'reel' {
  const norm = (raw || '').toLowerCase();
  if (norm.includes('sidecar') || norm.includes('carousel')) return 'carousel';
  if (norm.includes('video') || norm.includes('reel')) return 'reel';
  return 'image';
}

function normalizeInstagramUsername(raw: string): string {
  const res = normalizeInstagramInput(raw);
  return res.ok ? res.username : '';
}

function extractHashtags(caption: string): string[] {
  const matches = caption.match(/#([a-zA-Z0-9_\u00C0-\u024F]+)/g) ?? [];
  return Array.from(new Set(matches.map((m) => m.slice(1).toLowerCase()))).slice(0, 30);
}

function computeEngagementRate(
  followersCount: number | null,
  posts: PublicPostSample[]
): number | null {
  if (!followersCount || followersCount <= 0 || posts.length === 0) return null;
  const totalEng = posts.reduce((acc, p) => acc + Math.max(0, p.likes) + Math.max(0, p.comments), 0);
  const avgEng = totalEng / posts.length;
  return Number(((avgEng / followersCount) * 100).toFixed(2));
}

function computePostingCadencePerWeek(posts: PublicPostSample[]): number | null {
  if (posts.length < 2) return null;
  const timestamps = posts
    .map((p) => Date.parse(p.publishedAt))
    .filter((t) => Number.isFinite(t))
    .sort((a, b) => a - b);
  if (timestamps.length < 2) return null;
  const spanDays = Math.max(1, (timestamps[timestamps.length - 1]! - timestamps[0]!) / (1000 * 60 * 60 * 24));
  return Number(((timestamps.length / spanDays) * 7).toFixed(2));
}

function buildInitials(name: string, username: string): string {
  const parts = (name || username).trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]![0] ?? ''}${parts[1]![0] ?? ''}`.toUpperCase();
  }
  return (username.slice(0, 2) || 'IG').toUpperCase();
}

/**
 * Normalizes a Zod-validated Apify profile dataset item into Viewora's strict
 * `PublicProfileData` contract. NEVER fabricates private metrics or historical growth.
 */
export function normalizeApifyProfileItem(item: ApifyProfileItem): PublicProfileData {
  const username = normalizeInstagramUsername(item.username) || item.username.trim().toLowerCase();
  const displayName = (item.fullName || `@${username}`).trim();
  const rawPosts = Array.isArray(item.latestPosts) ? item.latestPosts.slice(0, 12) : [];

  const recentPosts: PublicPostSample[] = rawPosts.map((p, idx) => {
    const caption = (p.caption || '').trim();
    const tags =
      Array.isArray(p.hashtags) && p.hashtags.length > 0
        ? p.hashtags.map((h) => h.replace(/^#/, '').toLowerCase()).filter(Boolean)
        : extractHashtags(caption);
    return {
      id: String(p.id ?? p.shortCode ?? `apify-post-${idx + 1}`),
      captionExcerpt: caption.slice(0, 180),
      mediaType: mapApifyPostType(p.type),
      likes: Math.max(0, Number(p.likesCount ?? 0)),
      comments: Math.max(0, Number(p.commentsCount ?? 0)),
      publishedAt: p.timestamp || new Date().toISOString(),
      hashtags: tags,
    };
  });

  const followersCount =
    typeof item.followersCount === 'number' && Number.isFinite(item.followersCount)
      ? Math.round(item.followersCount)
      : null;

  return {
    username,
    displayName,
    bio: (item.biography || '').trim(),
    category: (item.businessCategoryName || 'Public Account').trim(),
    externalUrl: item.externalUrl ? item.externalUrl.trim() : null,
    isVerified: Boolean(item.verified),
    isBusinessAccount: Boolean(item.isBusinessAccount),
    isPrivate: Boolean(item.private),
    avatarInitials: buildInitials(displayName, username),
    avatarAccent: '#7957FF',
    followersCount,
    followingCount:
      typeof item.followsCount === 'number' && Number.isFinite(item.followsCount)
        ? Math.round(item.followsCount)
        : null,
    postsCount:
      typeof item.postsCount === 'number' && Number.isFinite(item.postsCount)
        ? Math.round(item.postsCount)
        : null,
    estimatedEngagementRate: computeEngagementRate(followersCount, recentPosts),
    postingCadencePerWeek: computePostingCadencePerWeek(recentPosts),
    recentPosts,
    // Strict invariant: NEVER fabricate historical follower growth.
    // Historical charts populate solely from recorded PostgreSQL snapshot observations.
    historicalTrend: [],
  };
}

function buildIdempotencyKey(actorId: ApifyActorId, input: Record<string, unknown>, tenantScope: string): string {
  const canonical = JSON.stringify({ actorId, tenantScope, input });
  return createHash('sha256').update(canonical).digest('hex').slice(0, 32);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export interface ApifyActorRunRequest<T> {
  actorId: string;
  input: Record<string, unknown>;
  schema: z.ZodType<T[]>;
  /** Optional tenant/workspace identifier for strict multi-tenant cache isolation */
  tenantId?: string;
  maxResults?: number;
  maxCostPerRunUsd?: number;
  cacheTtlSeconds?: number;
  bypassDistributedStore?: boolean;
  /** Optional custom fetch implementation for mocked unit/contract tests */
  fetchImpl?: typeof fetch;
}

export interface ApifyActorRunResult<T> {
  ok: boolean;
  actorId: string;
  runId: string | null;
  items: T[];
  fromCache: boolean;
  fetchedAt: string;
  ttlSeconds: number;
  estimatedCostUsd: number;
  confirmedCostUsd: number | null;
  error?: string;
  httpStatus?: number | null;
}

/**
 * Executes an approved Apify Actor asynchronously via Apify REST API v2 with:
 *   - Strict PROVIDER_APIFY_ENABLED=true + server-side APIFY_API_TOKEN enforcement
 *   - Strict approved-Actor allowlist enforcement
 *   - Authorization: Bearer header ONLY (never ?token= in URLs)
 *   - SSRF allowlist (`https://api.apify.com`) & bounded JSON reading
 *   - Daily/monthly USD budget caps + per-run `maxTotalChargeUsd` + `maxItems`
 *   - Duplicate in-flight coalescing + tenant-isolated TTL cache
 *   - Polling with AbortSignal timeout + actual `usageTotalUsd` cost settlement
 *   - Redacted error reporting (tokens never leak into errors or logs)
 */
export async function executeApprovedApifyActorRun<T>(
  req: ApifyActorRunRequest<T>
): Promise<ApifyActorRunResult<T>> {
  const nowIso = new Date().toISOString();
  const metrics = getApifyMetricsState();

  if (!isApprovedApifyActor(req.actorId)) {
    return {
      ok: false,
      actorId: req.actorId,
      runId: null,
      items: [],
      fromCache: false,
      fetchedAt: nowIso,
      ttlSeconds: 0,
      estimatedCostUsd: 0,
      confirmedCostUsd: null,
      httpStatus: 403,
      error: `Apify Actor "${req.actorId}" is not on Viewora's approved Actor allowlist.`,
    };
  }

  const spec = APIFY_APPROVED_ACTORS[req.actorId];
  const env = getEnv();
  const { maxResults, maxCostUsd, estimatedCostUsd } = clampActorRunCaps(
    spec,
    req.maxResults,
    req.maxCostPerRunUsd
  );

  // Enforce Apify-specific daily & monthly budget caps before touching network
  const activeDailySpend = Math.max(metrics.dailyConfirmedSpentUsd, metrics.dailyEstimatedSpentUsd);
  const activeMonthlySpend = Math.max(
    metrics.monthlyConfirmedSpentUsd,
    metrics.monthlyEstimatedSpentUsd
  );
  if (
    env.APIFY_DAILY_BUDGET_USD <= 0 ||
    activeDailySpend + estimatedCostUsd > env.APIFY_DAILY_BUDGET_USD ||
    env.APIFY_MONTHLY_BUDGET_USD <= 0 ||
    activeMonthlySpend + estimatedCostUsd > env.APIFY_MONTHLY_BUDGET_USD
  ) {
    return {
      ok: false,
      actorId: spec.actorId,
      runId: null,
      items: [],
      fromCache: false,
      fetchedAt: nowIso,
      ttlSeconds: 0,
      estimatedCostUsd: 0,
      confirmedCostUsd: null,
      httpStatus: 429,
      error: `Apify budget ceiling reached (daily cap $${env.APIFY_DAILY_BUDGET_USD.toFixed(2)}, monthly cap $${env.APIFY_MONTHLY_BUDGET_USD.toFixed(2)}).`,
    };
  }

  const tenantScope = (req.tenantId || 'public_shared').trim().toLowerCase();
  const idempotencyKey = buildIdempotencyKey(spec.actorId, req.input, tenantScope);
  const cacheKey = `actor:${spec.apiSlug}:${tenantScope}:${idempotencyKey}`;
  const fetchFn = req.fetchImpl ?? fetch;

  let capturedRunId: string | null = null;
  let capturedConfirmedCostUsd: number | null = null;

  const gatewayResult = await defaultApiGateway.execute<T[]>({
    providerId: APIFY_PROVIDER_ID,
    operation: `actor_run:${spec.actorId}`,
    cacheKey,
    cacheTtlSeconds: req.cacheTtlSeconds ?? 1800,
    estimatedCostUsd,
    schema: req.schema,
    bypassDistributedStore: req.bypassDistributedStore,
    policyOverride: {
      timeoutMs: Math.max(5000, env.APIFY_MAX_RUN_WAIT_MS + 5000),
    },
    execute: async (signal) => {
      const token = (env.APIFY_API_TOKEN || '').trim();
      const actorTelemetry = metrics.perActor[spec.actorId];
      metrics.actorRuns += 1;
      actorTelemetry.actorRuns += 1;
      metrics.lastRunAt = new Date().toISOString();
      actorTelemetry.lastRunAt = metrics.lastRunAt;

      // 1. Start asynchronous Actor run with native maxTotalChargeUsd & maxItems caps
      const startUrl = new URL(`${APIFY_API_BASE_URL}/acts/${spec.apiSlug}/runs`);
      startUrl.searchParams.set('maxTotalChargeUsd', String(maxCostUsd));
      startUrl.searchParams.set('maxItems', String(maxResults));
      startUrl.searchParams.set('timeout', String(Math.max(10, Math.ceil(env.APIFY_MAX_RUN_WAIT_MS / 1000))));

      const startSsrf = validateOutboundProviderUrl(APIFY_PROVIDER_ID, startUrl.toString());
      if (!startSsrf.ok) {
        metrics.failedRuns += 1;
        actorTelemetry.failedRuns += 1;
        return { ok: false, status: 400, errorMessage: startSsrf.error };
      }

      metrics.apiRequests += 1;
      const startRes = await fetchFn(startUrl.toString(), {
        method: 'POST',
        signal,
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify(req.input),
      });

      if (!startRes.ok) {
        metrics.failedRuns += 1;
        actorTelemetry.failedRuns += 1;
        return {
          ok: false,
          status: startRes.status,
          errorMessage: redactSecretsAndPii(`Apify run start failed (HTTP ${startRes.status}).`),
        };
      }

      const startJson = await readBoundedResponseJson(startRes);
      if (!startJson.ok) {
        metrics.failedRuns += 1;
        actorTelemetry.failedRuns += 1;
        return { ok: false, status: 502, errorMessage: startJson.error };
      }

      const parsedStart = apifyRunEnvelopeSchema.safeParse(startJson.data);
      if (!parsedStart.success) {
        metrics.failedRuns += 1;
        actorTelemetry.failedRuns += 1;
        return { ok: false, status: 502, errorMessage: 'Malformed Apify Actor run envelope.' };
      }

      let runData = parsedStart.data.data;
      capturedRunId = runData.id;

      // 2. Poll Actor run until terminal state or timeout
      const pollDeadline = Date.now() + env.APIFY_MAX_RUN_WAIT_MS;
      while (runData.status === 'READY' || runData.status === 'RUNNING') {
        if (signal.aborted || Date.now() >= pollDeadline) {
          metrics.failedRuns += 1;
          actorTelemetry.failedRuns += 1;
          return {
            ok: false,
            status: 408,
            errorMessage: `Apify Actor run ${runData.id} exceeded wait limit (${env.APIFY_MAX_RUN_WAIT_MS}ms).`,
          };
        }
        await sleep(Math.min(env.APIFY_POLL_INTERVAL_MS, Math.max(50, pollDeadline - Date.now())));

        const pollUrl = `${APIFY_API_BASE_URL}/actor-runs/${encodeURIComponent(runData.id)}`;
        const pollSsrf = validateOutboundProviderUrl(APIFY_PROVIDER_ID, pollUrl);
        if (!pollSsrf.ok) {
          metrics.failedRuns += 1;
          actorTelemetry.failedRuns += 1;
          return { ok: false, status: 400, errorMessage: pollSsrf.error };
        }

        metrics.apiRequests += 1;
        const pollRes = await fetchFn(pollUrl, {
          method: 'GET',
          signal,
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: 'application/json',
          },
        });

        if (!pollRes.ok) {
          metrics.failedRuns += 1;
          actorTelemetry.failedRuns += 1;
          return {
            ok: false,
            status: pollRes.status,
            errorMessage: redactSecretsAndPii(`Apify run poll failed (HTTP ${pollRes.status}).`),
          };
        }

        const pollJson = await readBoundedResponseJson(pollRes);
        if (!pollJson.ok) {
          metrics.failedRuns += 1;
          actorTelemetry.failedRuns += 1;
          return { ok: false, status: 502, errorMessage: pollJson.error };
        }

        const parsedPoll = apifyRunEnvelopeSchema.safeParse(pollJson.data);
        if (!parsedPoll.success) {
          metrics.failedRuns += 1;
          actorTelemetry.failedRuns += 1;
          return { ok: false, status: 502, errorMessage: 'Malformed Apify run status payload.' };
        }
        runData = parsedPoll.data.data;
      }

      if (runData.status !== 'SUCCEEDED' || !runData.defaultDatasetId) {
        metrics.failedRuns += 1;
        actorTelemetry.failedRuns += 1;
        const confirmedFailCost =
          typeof runData.usageTotalUsd === 'number' ? runData.usageTotalUsd : 0;
        capturedConfirmedCostUsd = confirmedFailCost;
        if (!req.bypassDistributedStore) {
          void reconcileApiSpendReservation({
            providerId: APIFY_PROVIDER_ID,
            reservedUsd: estimatedCostUsd,
            actualUsd: confirmedFailCost,
            outcome: 'failed_refunded',
          }).catch(() => undefined);
        }
        return {
          ok: false,
          status: runData.status === 'TIMED-OUT' ? 504 : 502,
          errorMessage: `Apify Actor run terminated with status ${runData.status}.`,
        };
      }

      // 3. Fetch bounded dataset items
      const datasetUrl = new URL(
        `${APIFY_API_BASE_URL}/datasets/${encodeURIComponent(runData.defaultDatasetId)}/items`
      );
      datasetUrl.searchParams.set('clean', 'true');
      datasetUrl.searchParams.set('format', 'json');
      datasetUrl.searchParams.set('limit', String(maxResults));

      const dsSsrf = validateOutboundProviderUrl(APIFY_PROVIDER_ID, datasetUrl.toString());
      if (!dsSsrf.ok) {
        metrics.failedRuns += 1;
        actorTelemetry.failedRuns += 1;
        return { ok: false, status: 400, errorMessage: dsSsrf.error };
      }

      metrics.apiRequests += 1;
      const dsRes = await fetchFn(datasetUrl.toString(), {
        method: 'GET',
        signal,
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
        },
      });

      if (!dsRes.ok) {
        metrics.failedRuns += 1;
        actorTelemetry.failedRuns += 1;
        return {
          ok: false,
          status: dsRes.status,
          errorMessage: redactSecretsAndPii(`Apify dataset fetch failed (HTTP ${dsRes.status}).`),
        };
      }

      const dsJson = await readBoundedResponseJson(dsRes);
      if (!dsJson.ok) {
        metrics.failedRuns += 1;
        actorTelemetry.failedRuns += 1;
        return { ok: false, status: 502, errorMessage: dsJson.error };
      }

      const confirmedCost =
        typeof runData.usageTotalUsd === 'number' && Number.isFinite(runData.usageTotalUsd)
          ? Number(runData.usageTotalUsd.toFixed(6))
          : null;
      capturedConfirmedCostUsd = confirmedCost;

      const settledCost = confirmedCost ?? estimatedCostUsd;
      metrics.succeededRuns += 1;
      actorTelemetry.succeededRuns += 1;
      const itemCount = Array.isArray(dsJson.data) ? dsJson.data.length : 0;
      metrics.resultsReceived += itemCount;
      actorTelemetry.resultsReceived += itemCount;

      metrics.estimatedCostUsd = Number((metrics.estimatedCostUsd + estimatedCostUsd).toFixed(6));
      actorTelemetry.estimatedCostUsd = Number(
        (actorTelemetry.estimatedCostUsd + estimatedCostUsd).toFixed(6)
      );
      metrics.dailyEstimatedSpentUsd = Number(
        (metrics.dailyEstimatedSpentUsd + estimatedCostUsd).toFixed(6)
      );
      metrics.monthlyEstimatedSpentUsd = Number(
        (metrics.monthlyEstimatedSpentUsd + estimatedCostUsd).toFixed(6)
      );

      if (confirmedCost !== null) {
        metrics.confirmedCostUsd = Number((metrics.confirmedCostUsd + confirmedCost).toFixed(6));
        actorTelemetry.confirmedCostUsd = Number(
          (actorTelemetry.confirmedCostUsd + confirmedCost).toFixed(6)
        );
        metrics.dailyConfirmedSpentUsd = Number(
          (metrics.dailyConfirmedSpentUsd + confirmedCost).toFixed(6)
        );
        metrics.monthlyConfirmedSpentUsd = Number(
          (metrics.monthlyConfirmedSpentUsd + confirmedCost).toFixed(6)
        );
      }

      if (!req.bypassDistributedStore) {
        void reconcileApiSpendReservation({
          providerId: APIFY_PROVIDER_ID,
          reservedUsd: estimatedCostUsd,
          actualUsd: settledCost,
          outcome: 'settled',
        }).catch(() => undefined);
      }

      return {
        ok: true,
        status: dsRes.status,
        data: dsJson.data,
        actualCostUsd: settledCost,
      };
    },
  });

  if (gatewayResult.fromCache) {
    metrics.cacheHits += 1;
  } else if (gatewayResult.ok) {
    metrics.cacheMisses += 1;
  }

  return {
    ok: gatewayResult.ok,
    actorId: spec.actorId,
    runId: capturedRunId,
    items: gatewayResult.data ?? [],
    fromCache: gatewayResult.fromCache,
    fetchedAt: gatewayResult.fetchedAt,
    ttlSeconds: gatewayResult.ttlSeconds,
    estimatedCostUsd: gatewayResult.fromCache ? 0 : estimatedCostUsd,
    confirmedCostUsd: gatewayResult.fromCache ? 0 : capturedConfirmedCostUsd,
    httpStatus: gatewayResult.httpStatus,
    error: gatewayResult.error ? redactSecretsAndPii(gatewayResult.error) : undefined,
  };
}

/**
 * Returns the consolidated Apify management snapshot for the Super Admin
 * Integration Center. Strictly masks all credentials and never exposes secrets.
 */
export function getApifyAdminSnapshot(): ApifyAdminManagementSnapshot {
  const env = getEnv();
  const cred = checkProviderCredentials(APIFY_PROVIDER_ID);
  const gatewaySnap = defaultApiGateway.getIntegrationCenterSnapshot();
  const killSwitched =
    gatewaySnap.costControl.globalKillSwitchActive ||
    Boolean(gatewaySnap.costControl.perProviderKillSwitches[APIFY_PROVIDER_ID]);

  const metrics = getApifyMetricsState();
  const totalLookups = metrics.cacheHits + metrics.cacheMisses;
  const hitRatePercent =
    totalLookups > 0 ? Number(((metrics.cacheHits / totalLookups) * 100).toFixed(1)) : 0;

  let readinessState: ApifyAdminManagementSnapshot['readinessState'];
  let readinessLabel: string;
  if (killSwitched) {
    readinessState = 'kill_switched';
    readinessLabel = 'EMERGENCY HALTED';
  } else if (!cred.flagEnabled && cred.credentialsConfigured) {
    readinessState = 'configured_disabled';
    readinessLabel = 'CONFIGURED — DISABLED';
  } else if (!cred.flagEnabled) {
    readinessState = 'disabled_by_flag';
    readinessLabel = 'UNCONFIGURED — DISABLED';
  } else if (!cred.credentialsConfigured) {
    readinessState = 'unconfigured';
    readinessLabel = 'UNCONFIGURED';
  } else {
    readinessState = 'enabled_ready';
    readinessLabel = 'ENABLED — READY';
  }

  const dailyBasis = Math.max(metrics.dailyConfirmedSpentUsd, metrics.dailyEstimatedSpentUsd);
  const monthlyBasis = Math.max(metrics.monthlyConfirmedSpentUsd, metrics.monthlyEstimatedSpentUsd);

  return {
    providerId: APIFY_PROVIDER_ID,
    readinessState,
    readinessLabel,
    activationFlagEnvVar: 'PROVIDER_APIFY_ENABLED',
    flagEnabled: cred.flagEnabled,
    credentialsConfigured: cred.credentialsConfigured,
    maskedCredentialStatus: getMaskedApifyTokenStatus(env.APIFY_API_TOKEN),
    webhookSecretConfigured: Boolean((env.APIFY_WEBHOOK_SECRET || '').trim().length >= 16),
    emergencyKillSwitchActive: killSwitched,
    connectionVerification: getLastApifyConnectionVerification(),
    limits: {
      dailyBudgetUsd: env.APIFY_DAILY_BUDGET_USD,
      monthlyBudgetUsd: env.APIFY_MONTHLY_BUDGET_USD,
      maxCostPerRunUsd: env.APIFY_MAX_COST_PER_RUN_USD,
      maxResultsPerRun: env.APIFY_MAX_RESULTS_PER_RUN,
      pollIntervalMs: env.APIFY_POLL_INTERVAL_MS,
      maxRunWaitMs: env.APIFY_MAX_RUN_WAIT_MS,
    },
    budgetUtilization: {
      daily: evaluateBudgetUtilization('apify_daily', dailyBasis, env.APIFY_DAILY_BUDGET_USD),
      monthly: evaluateBudgetUtilization('apify_monthly', monthlyBasis, env.APIFY_MONTHLY_BUDGET_USD),
    },
    cachePerformance: {
      hits: metrics.cacheHits,
      misses: metrics.cacheMisses,
      hitRatePercent,
      ttlSeconds: 1800,
    },
    metrics: {
      ...metrics,
      perActor: {
        'apify/instagram-profile-scraper': { ...metrics.perActor['apify/instagram-profile-scraper'] },
        'apify/instagram-reel-scraper': { ...metrics.perActor['apify/instagram-reel-scraper'] },
        'apify/instagram-hashtag-scraper': { ...metrics.perActor['apify/instagram-hashtag-scraper'] },
        'apify/instagram-post-scraper': { ...metrics.perActor['apify/instagram-post-scraper'] },
        'apify/instagram-search-scraper': { ...metrics.perActor['apify/instagram-search-scraper'] },
      },
    },
    approvedActors: Object.values(APIFY_APPROVED_ACTORS),
    complianceNotice:
      'Disabled by default (PROVIDER_APIFY_ENABLED=false). Public visibility or Apify Store availability does NOT prove Meta/Instagram commercial rights; legal counsel sign-off required prior to live activation.',
  };
}

/**
 * Viewora `InstagramDataProvider` implementation backed by Apify REST API v2.
 * Strictly inactive until `PROVIDER_APIFY_ENABLED=true` AND `APIFY_API_TOKEN` is set.
 */
export class ApifyPublicInstagramProvider implements InstagramDataProvider {
  readonly id = APIFY_PROVIDER_ID;
  readonly kind = APIFY_PROVIDER_ID;
  readonly label = 'Apify Public Instagram Provider';

  private readonly fetchImpl?: typeof fetch;
  private readonly bypassDistributedStore: boolean;

  constructor(options?: { fetchImpl?: typeof fetch; bypassDistributedStore?: boolean }) {
    this.fetchImpl = options?.fetchImpl;
    this.bypassDistributedStore = options?.bypassDistributedStore ?? false;
  }

  isConfigured(): boolean {
    return isProviderEffectivelyEnabled(APIFY_PROVIDER_ID);
  }

  async checkHealth(): Promise<ProviderHealth> {
    const now = new Date().toISOString();
    const cred = checkProviderCredentials(APIFY_PROVIDER_ID);
    const circuit = defaultApiGateway.getCircuitState(APIFY_PROVIDER_ID);

    if (!cred.flagEnabled) {
      return {
        providerId: this.id,
        providerKind: this.kind,
        providerLabel: this.label,
        configured: false,
        status: 'disabled',
        latencyMs: null,
        message: 'Disabled by feature flag (PROVIDER_APIFY_ENABLED=false).',
        checkedAt: now,
      };
    }

    if (!cred.credentialsConfigured) {
      return {
        providerId: this.id,
        providerKind: this.kind,
        providerLabel: this.label,
        configured: false,
        status: 'unavailable',
        latencyMs: null,
        message: `Missing required server credentials: ${cred.missingEnvVars.join(', ')}.`,
        checkedAt: now,
      };
    }

    if (circuit === 'open') {
      return {
        providerId: this.id,
        providerKind: this.kind,
        providerLabel: this.label,
        configured: true,
        status: 'degraded',
        latencyMs: null,
        message: 'Apify circuit breaker is open during upstream cooldown.',
        checkedAt: now,
      };
    }

    return {
      providerId: this.id,
      providerKind: this.kind,
      providerLabel: this.label,
      configured: true,
      status: 'healthy',
      latencyMs: null,
      message: 'Apify adapter configured and ready via server-side Authorization header.',
      checkedAt: now,
    };
  }

  async getPublicProfile(username: string): Promise<ProviderResponse<PublicProfileData>> {
    const now = new Date().toISOString();
    const cleanUsername = normalizeInstagramUsername(username);

    if (!this.isConfigured()) {
      return {
        data: null,
        meta: {
          providerId: this.id,
          providerKind: this.kind,
          providerLabel: this.label,
          availability: 'unavailable',
          dataClass: 'live',
          confidence: 'low',
          freshness: { fetchedAt: now, ttlSeconds: 0, isStale: true },
          limitations: [
            'Apify provider is disabled (PROVIDER_APIFY_ENABLED=false) or APIFY_API_TOKEN is missing.',
          ],
          notice: 'Apify public Instagram provider is currently disabled.',
        },
      };
    }

    if (!cleanUsername) {
      return {
        data: null,
        meta: {
          providerId: this.id,
          providerKind: this.kind,
          providerLabel: this.label,
          availability: 'unavailable',
          dataClass: 'live',
          confidence: 'low',
          freshness: { fetchedAt: now, ttlSeconds: 0, isStale: true },
          limitations: ['Invalid Instagram handle supplied.'],
          notice: 'Please provide a valid public Instagram username.',
        },
      };
    }

    const run = await executeApprovedApifyActorRun<ApifyProfileItem>({
      actorId: 'apify/instagram-profile-scraper',
      input: { usernames: [cleanUsername] },
      schema: apifyProfileDatasetSchema,
      maxResults: 1,
      bypassDistributedStore: this.bypassDistributedStore,
      fetchImpl: this.fetchImpl,
    });

    if (!run.ok || run.items.length === 0) {
      return {
        data: null,
        meta: {
          providerId: this.id,
          providerKind: this.kind,
          providerLabel: this.label,
          availability: 'unavailable',
          dataClass: 'live',
          confidence: 'low',
          freshness: { fetchedAt: run.fetchedAt, ttlSeconds: 0, isStale: true },
          limitations: [
            run.error ?? 'No public profile record was returned by Apify.',
            'Private accounts, deleted handles, and rate-limited profiles cannot be retrieved.',
          ],
          notice: run.error ?? 'Public profile data is temporarily unavailable.',
        },
      };
    }

    const rawItem = run.items[0]!;
    if (rawItem.private) {
      return {
        data: null,
        meta: {
          providerId: this.id,
          providerKind: this.kind,
          providerLabel: this.label,
          availability: 'private_account',
          dataClass: run.fromCache ? 'cached' : 'live',
          confidence: 'high',
          freshness: { fetchedAt: run.fetchedAt, ttlSeconds: run.ttlSeconds, isStale: false },
          limitations: [
            'This Instagram account is private.',
            'Viewora strictly refuses to access, bypass, or scrape private Instagram accounts.',
          ],
          notice: 'Private account detected. Access is blocked in accordance with Viewora privacy policy.',
        },
      };
    }

    const normalized = normalizeApifyProfileItem(rawItem);
    return {
      data: normalized,
      meta: {
        providerId: this.id,
        providerKind: this.kind,
        providerLabel: this.label,
        availability: 'available',
        dataClass: run.fromCache ? 'cached' : 'live',
        confidence: 'medium',
        freshness: { fetchedAt: run.fetchedAt, ttlSeconds: run.ttlSeconds, isStale: false },
        limitations: [
          'Public profile metadata and recent public posts only.',
          'Reach, impressions, saves, audience demographics, and Stories are unavailable.',
          'Historical growth charts build strictly from recorded Viewora observations over time.',
        ],
        notice: run.fromCache
          ? 'Served from Viewora cached Apify observation within TTL.'
          : 'Retrieved from Apify public Instagram profile observation.',
      },
    };
  }

  async getStoryAvailability(username: string): Promise<ProviderResponse<StoryAvailabilityData>> {
    const now = new Date().toISOString();
    return {
      data: {
        username: normalizeInstagramUsername(username) || username,
        storiesSupported: false,
        activeStoryCount: null,
        reason:
          'Apify public profile actors do not support authenticated third-party Instagram Stories or anonymous story viewing.',
        anonymityDisclosure:
          'Viewora never bypasses Instagram login/privacy controls or collects Instagram credentials.',
      },
      meta: {
        providerId: this.id,
        providerKind: this.kind,
        providerLabel: this.label,
        availability: 'unavailable',
        dataClass: 'live',
        confidence: 'high',
        freshness: { fetchedAt: now, ttlSeconds: 0, isStale: false },
        limitations: ['Stories require first-party Meta OAuth authorization by the account owner.'],
        notice: 'Stories are unsupported via Apify public actors.',
      },
    };
  }
}
