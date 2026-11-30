import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import type { PrismaClient } from '@prisma/client';
import {
  defaultApiGateway,
  PROVIDER_ACTIVATION_CHECKLIST_ITEMS,
  reconcileApiSpendReservation,
  recoverExpiredDistributedReservations,
  reserveDistributedApiBudget,
} from '@/lib/integrations';
import { POST as apifyWebhookPost } from '@/app/api/webhooks/apify/route';
import { POST as adminActionsPost } from '@/app/api/admin/actions/route';
import {
  APIFY_APPROVED_ACTORS,
  APIFY_PROVIDER_ID,
  ApifyPublicInstagramProvider,
  apifyProfileDatasetSchema,
  computeEffectiveActorLimits,
  computeEffectiveApifyLimits,
  evaluateApifyPilotGate,
  executeApprovedApifyActorRun,
  getApifyAdminSnapshot,
  getMaskedApifyTokenStatus,
  normalizeApifyProfileItem,
  resetApifyMetricsForTests,
  resetApifyWebhookReplayCacheForTests,
  verifyApifyReadOnlyConnection,
  verifyApifyWebhookRequest,
} from './apify';

const TEST_FAKE_TOKEN = 'apify_api_TestMockTokenDoNotUseInProduction123456';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

describe('Apify Primary Data Provider Adapter — Mocked Contract & Integration Tests', () => {
  const envBackup: Record<string, string | undefined> = {};
  const watchedVars = [
    'PROVIDER_APIFY_ENABLED',
    'APIFY_CONTROLLED_PILOT_AUTHORIZED',
    'APIFY_API_TOKEN',
    'APIFY_DAILY_BUDGET_USD',
    'APIFY_MONTHLY_BUDGET_USD',
    'APIFY_MAX_COST_PER_RUN_USD',
    'APIFY_MAX_RESULTS_PER_RUN',
    'APIFY_WEBHOOK_SECRET',
    'APIFY_POLL_INTERVAL_MS',
    'APIFY_MAX_RUN_WAIT_MS',
    'API_DAILY_COST_CAP_USD',
    'API_MONTHLY_COST_CAP_USD',
  ];

  beforeEach(() => {
    for (const k of watchedVars) {
      envBackup[k] = process.env[k];
      delete process.env[k];
    }
    defaultApiGateway.resetForTests();
    resetApifyMetricsForTests();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    for (const k of watchedVars) {
      if (envBackup[k] === undefined) {
        delete process.env[k];
      } else {
        process.env[k] = envBackup[k];
      }
    }
    defaultApiGateway.resetForTests();
    resetApifyMetricsForTests();
  });

  it('remains strictly disabled by default even when an API token is configured', async () => {
    process.env.APIFY_API_TOKEN = TEST_FAKE_TOKEN;
    process.env.PROVIDER_APIFY_ENABLED = 'false';

    const provider = new ApifyPublicInstagramProvider({ bypassDistributedStore: true });
    expect(provider.isConfigured()).toBe(false);

    const health = await provider.checkHealth();
    expect(health.status).toBe('disabled');
    expect(health.configured).toBe(false);

    const lookup = await provider.getPublicProfile('viewora.studio');
    expect(lookup.data).toBeNull();
    expect(lookup.meta.availability).toBe('unavailable');
    expect(lookup.meta.notice).toMatch(/disabled/i);

    const adminSnap = getApifyAdminSnapshot();
    expect(adminSnap.readinessState).toBe('configured_disabled');
    expect(adminSnap.readinessLabel).toBe('CONFIGURED — DISABLED');
    expect(adminSnap.maskedCredentialStatus).not.toContain(TEST_FAKE_TOKEN);
    expect(adminSnap.maskedCredentialStatus).toContain('apify_api_***');
  });

  it('rejects unapproved Actors outside the server-side allowlist without making network requests', async () => {
    process.env.PROVIDER_APIFY_ENABLED = 'true';
    process.env.APIFY_API_TOKEN = TEST_FAKE_TOKEN;

    const mockFetch = vi.fn();
    const res = await executeApprovedApifyActorRun({
      actorId: 'random-user/unapproved-private-scraper',
      input: { usernames: ['test'] },
      schema: apifyProfileDatasetSchema,
      bypassDistributedStore: true,
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    expect(res.ok).toBe(false);
    expect(res.httpStatus).toBe(403);
    expect(res.error).toMatch(/not on Viewora's approved Actor allowlist/i);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('coordinates async Actor run -> poll -> dataset fetch with Bearer auth, maxTotalChargeUsd, confirmed cost settlement, caching, and zero fabricated history', async () => {
    process.env.PROVIDER_APIFY_ENABLED = 'true';
    process.env.APIFY_API_TOKEN = TEST_FAKE_TOKEN;
    process.env.APIFY_POLL_INTERVAL_MS = '100';
    process.env.APIFY_MAX_RUN_WAIT_MS = '5000';
    process.env.APIFY_MAX_COST_PER_RUN_USD = '0.25';
    process.env.APIFY_MAX_RESULTS_PER_RUN = '25';

    const calls: Array<{ url: string; method: string; authHeader: string | null }> = [];
    const mockFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const headers = new Headers(init?.headers);
      calls.push({
        url,
        method: init?.method ?? 'GET',
        authHeader: headers.get('authorization'),
      });

      if (url.includes('/acts/apify~instagram-profile-scraper/runs')) {
        return jsonResponse({
          data: {
            id: 'run_abc123',
            status: 'RUNNING',
            defaultDatasetId: 'ds_xyz789',
          },
        }, 201);
      }

      if (url.includes('/actor-runs/run_abc123')) {
        return jsonResponse({
          data: {
            id: 'run_abc123',
            status: 'SUCCEEDED',
            defaultDatasetId: 'ds_xyz789',
            usageTotalUsd: 0.0026,
          },
        });
      }

      if (url.includes('/datasets/ds_xyz789/items')) {
        return jsonResponse([
          {
            username: 'nordic.coffee',
            fullName: 'Nordic Coffee Roasters',
            biography: 'Specialty coffee in Copenhagen #coffee #roastery',
            externalUrl: 'https://nordiccoffee.example',
            followersCount: 24500,
            followsCount: 310,
            postsCount: 412,
            verified: true,
            isBusinessAccount: true,
            businessCategoryName: 'Coffee Shop',
            private: false,
            latestPosts: [
              {
                id: 'p1',
                type: 'Image',
                caption: 'Morning pour-over #coffee #specialty',
                likesCount: 920,
                commentsCount: 44,
                timestamp: '2026-11-28T09:00:00.000Z',
                hashtags: ['coffee', 'specialty'],
              },
              {
                id: 'p2',
                type: 'Video',
                caption: 'Roast day reel #roastery',
                likesCount: 1410,
                commentsCount: 68,
                timestamp: '2026-11-25T11:00:00.000Z',
              },
            ],
          },
        ]);
      }

      return jsonResponse({ error: 'unexpected url' }, 404);
    });

    const provider = new ApifyPublicInstagramProvider({
      fetchImpl: mockFetch as unknown as typeof fetch,
      bypassDistributedStore: true,
    });

    const first = await provider.getPublicProfile('@nordic.coffee');
    expect(first.meta.availability).toBe('available');
    expect(first.meta.dataClass).toBe('live');
    expect(first.data?.username).toBe('nordic.coffee');
    expect(first.data?.followersCount).toBe(24500);
    expect(first.data?.recentPosts).toHaveLength(2);
    expect(first.data?.recentPosts[1]?.mediaType).toBe('reel');
    // Crucial compliance invariant: NEVER fabricate historical growth
    expect(first.data?.historicalTrend).toEqual([]);

    // Verify strict Authorization: Bearer transport and zero token leakage in URLs
    expect(calls).toHaveLength(3);
    for (const c of calls) {
      expect(c.authHeader).toBe(`Bearer ${TEST_FAKE_TOKEN}`);
      expect(c.url).not.toContain(TEST_FAKE_TOKEN);
      expect(c.url).not.toContain('token=');
    }
    expect(calls[0]?.url).toContain('maxTotalChargeUsd=0.25');
    expect(calls[0]?.url).toContain('maxItems=1');

    // Second call for the same handle serves from cache with zero additional Apify runs
    const second = await provider.getPublicProfile('nordic.coffee');
    expect(second.meta.availability).toBe('available');
    expect(second.meta.dataClass).toBe('cached');
    expect(calls).toHaveLength(3);

    // Super Admin telemetry confirms requests, runs, results, confirmed cost, and cache hit rate
    const snap = getApifyAdminSnapshot();
    expect(snap.metrics.apiRequests).toBe(3);
    expect(snap.metrics.actorRuns).toBe(1);
    expect(snap.metrics.succeededRuns).toBe(1);
    expect(snap.metrics.failedRuns).toBe(0);
    expect(snap.metrics.resultsReceived).toBe(1);
    expect(snap.metrics.confirmedCostUsd).toBeCloseTo(0.0026, 6);
    expect(snap.cachePerformance.hits).toBe(1);
    expect(snap.cachePerformance.misses).toBe(1);
    expect(snap.cachePerformance.hitRatePercent).toBe(50);
    expect(snap.approvedActors).toHaveLength(Object.keys(APIFY_APPROVED_ACTORS).length);
  });

  it('refuses private Instagram accounts immediately without fabricating data', async () => {
    process.env.PROVIDER_APIFY_ENABLED = 'true';
    process.env.APIFY_API_TOKEN = TEST_FAKE_TOKEN;

    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/runs')) {
        return jsonResponse({ data: { id: 'run_priv', status: 'SUCCEEDED', defaultDatasetId: 'ds_priv', usageTotalUsd: 0.002 } });
      }
      return jsonResponse([{ username: 'private.handle', private: true }]);
    });

    const provider = new ApifyPublicInstagramProvider({
      fetchImpl: mockFetch as unknown as typeof fetch,
      bypassDistributedStore: true,
    });

    const res = await provider.getPublicProfile('private.handle');
    expect(res.data).toBeNull();
    expect(res.meta.availability).toBe('private_account');

    // Stories always honestly report unsupported
    const stories = await provider.getStoryAvailability('private.handle');
    expect(stories.data?.storiesSupported).toBe(false);
    expect(stories.meta.availability).toBe('unavailable');
  });

  it('enforces daily/monthly budget caps, emergency kill switch, and token-redacted error reporting', async () => {
    process.env.PROVIDER_APIFY_ENABLED = 'true';
    process.env.APIFY_API_TOKEN = TEST_FAKE_TOKEN;
    process.env.APIFY_DAILY_BUDGET_USD = '0.0001';

    const mockFetch = vi.fn();
    const capped = await executeApprovedApifyActorRun({
      actorId: 'apify/instagram-profile-scraper',
      input: { usernames: ['budget.test'] },
      schema: apifyProfileDatasetSchema,
      bypassDistributedStore: true,
      fetchImpl: mockFetch as unknown as typeof fetch,
    });
    expect(capped.ok).toBe(false);
    expect(capped.httpStatus).toBe(429);
    expect(mockFetch).not.toHaveBeenCalled();

    // Emergency kill switch blocks execution even with generous budget
    process.env.APIFY_DAILY_BUDGET_USD = '50';
    defaultApiGateway.setProviderKillSwitch(APIFY_PROVIDER_ID, true);
    const halted = await executeApprovedApifyActorRun({
      actorId: 'apify/instagram-profile-scraper',
      input: { usernames: ['halt.test'] },
      schema: apifyProfileDatasetSchema,
      bypassDistributedStore: true,
      fetchImpl: mockFetch as unknown as typeof fetch,
    });
    expect(halted.ok).toBe(false);
    expect(halted.error).toMatch(/kill switch/i);
    expect(getApifyAdminSnapshot().readinessState).toBe('kill_switched');
    expect(mockFetch).not.toHaveBeenCalled();

    // Token leakage is scrubbed from network errors
    defaultApiGateway.setProviderKillSwitch(APIFY_PROVIDER_ID, false);
    const leakyFetch = vi.fn(async () => {
      throw new Error(`Upstream failure with Bearer ${TEST_FAKE_TOKEN} and token=${TEST_FAKE_TOKEN}`);
    });
    const failed = await executeApprovedApifyActorRun({
      actorId: 'apify/instagram-profile-scraper',
      input: { usernames: ['error.test'] },
      schema: apifyProfileDatasetSchema,
      bypassDistributedStore: true,
      fetchImpl: leakyFetch as unknown as typeof fetch,
    });
    expect(failed.ok).toBe(false);
    expect(failed.error).not.toContain(TEST_FAKE_TOKEN);
  });

  it('verifies Apify webhook secrets via timing-safe header transport and rejects query-string secrets', () => {
    const validSecret = 'apify-webhook-secret-0123456789abcdef';
    process.env.APIFY_WEBHOOK_SECRET = validSecret;

    expect(
      verifyApifyWebhookRequest({
        url: 'https://instagram1-beta.vercel.app/api/webhooks/apify',
        headers: new Headers({ authorization: `Bearer ${validSecret}` }),
      })
    ).toBe(true);

    expect(
      verifyApifyWebhookRequest({
        url: 'https://instagram1-beta.vercel.app/api/webhooks/apify',
        headers: new Headers({ 'x-apify-webhook-secret': validSecret }),
      })
    ).toBe(true);

    // Reject forged secret
    expect(
      verifyApifyWebhookRequest({
        url: 'https://instagram1-beta.vercel.app/api/webhooks/apify',
        headers: new Headers({ authorization: 'Bearer wrong-secret-value-0123456789abcdef' }),
      })
    ).toBe(false);

    // Reject secret leaked in URL query string even when header matches
    expect(
      verifyApifyWebhookRequest({
        url: `https://instagram1-beta.vercel.app/api/webhooks/apify?secret=${validSecret}`,
        headers: new Headers({ authorization: `Bearer ${validSecret}` }),
      })
    ).toBe(false);

    expect(getMaskedApifyTokenStatus('')).toBe('Not configured');
    expect(getMaskedApifyTokenStatus('replace_me_token')).toContain('placeholder');
    const normalized = normalizeApifyProfileItem({ username: 'CleanHandle', followersCount: 100 });
    expect(normalized.username).toBe('cleanhandle');
    expect(normalized.historicalTrend).toEqual([]);
  });

  it('performs $0 read-only Apify connection verification without starting any Actor runs', async () => {
    process.env.APIFY_API_TOKEN = TEST_FAKE_TOKEN;
    process.env.PROVIDER_APIFY_ENABLED = 'false'; // Works safely while provider remains disabled!
    process.env.APIFY_DAILY_BUDGET_USD = '1';
    process.env.APIFY_MONTHLY_BUDGET_USD = '4';
    process.env.APIFY_MAX_COST_PER_RUN_USD = '0.10';
    process.env.APIFY_MAX_RESULTS_PER_RUN = '10';

    const requestedUrls: string[] = [];
    const mockFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      requestedUrls.push(`${init?.method ?? 'GET'} ${url}`);
      expect(new Headers(init?.headers).get('authorization')).toBe(`Bearer ${TEST_FAKE_TOKEN}`);
      expect(url).not.toContain(TEST_FAKE_TOKEN);

      if (url.endsWith('/users/me')) {
        return jsonResponse({ data: { id: 'usr_123', username: 'viewora_ops', plan: { id: 'FREE' } } });
      }
      if (url.endsWith('/users/me/limits')) {
        return jsonResponse({
          data: {
            limits: { maxMonthlyUsageUsd: 5, maxConcurrentActorJobs: 5, dataRetentionDays: 7 },
            current: { monthlyUsageUsd: 0.27 },
          },
        });
      }
      if (url.endsWith('/acts/apify~instagram-profile-scraper')) {
        return jsonResponse({ data: { id: 'act_prof', name: 'instagram-profile-scraper', username: 'apify' } });
      }
      return jsonResponse({ error: 'unexpected' }, 404);
    });

    const verification = await verifyApifyReadOnlyConnection({
      fetchImpl: mockFetch as unknown as typeof fetch,
      bypassPersistence: true,
    });

    expect(verification.ok).toBe(true);
    expect(verification.status).toBe('verified');
    expect(verification.tokenValid).toBe(true);
    expect(verification.planId).toBe('FREE');
    expect(verification.monthlyUsageUsd).toBe(0.27);
    expect(verification.maxMonthlyUsageUsd).toBe(5);
    expect(verification.remainingAllowanceUsd).toBe(4.73);
    expect(verification.maxConcurrentRuns).toBe(5);
    expect(verification.dataRetentionDays).toBe(7);
    expect(verification.approvedActorAccessible).toBe(true);
    expect(verification.actorRunsStarted).toBe(0);
    expect(verification.lastSuccessfulVerificationAt).toBeTruthy();
    expect(verification.readOnlyVerificationCount).toBe(1);
    expect(typeof verification.verificationLatencyMs).toBe('number');
    // Guarantee zero POST /runs requests were made
    expect(requestedUrls.every((u) => u.startsWith('GET '))).toBe(true);
    expect(requestedUrls.some((u) => u.includes('/runs'))).toBe(false);

    const snap = getApifyAdminSnapshot();
    expect(snap.readinessLabel).toBe('CONFIGURED — DISABLED');
    expect(snap.connectionVerification.status).toBe('verified');
    expect(snap.metrics.actorRuns).toBe(0);
    expect(snap.metrics.readOnlyVerificationRequests).toBe(1);
    expect(snap.limits.dailyBudgetUsd).toBe(1);
    expect(snap.limits.monthlyBudgetUsd).toBe(4);
    expect(snap.limits.maxCostPerRunUsd).toBe(0.1);
    expect(snap.limits.maxResultsPerRun).toBe(10);
    // Strict lowest-applicable-limit precedence across all 5 registered Actors
    for (const actor of snap.approvedActors) {
      expect(actor.effectiveMaxResults).toBeLessThanOrEqual(10);
      expect(actor.effectiveMaxCostPerRunUsd).toBeLessThanOrEqual(0.1);
      expect(actor.technicallyRegistered).toBe(true);
      expect(actor.legallyAuthorized).toBe(false);
    }
  });

  it('enforces strict lowest-applicable-limit precedence across Global, Provider, Actor, Membership & Platform allowance', () => {
    process.env.API_DAILY_COST_CAP_USD = '0.50';
    process.env.API_MONTHLY_COST_CAP_USD = '3.00';
    process.env.APIFY_DAILY_BUDGET_USD = '1';
    process.env.APIFY_MONTHLY_BUDGET_USD = '4';
    process.env.APIFY_MAX_COST_PER_RUN_USD = '0.10';
    process.env.APIFY_MAX_RESULTS_PER_RUN = '10';

    const { configuredLimits, effectiveLimits } = computeEffectiveApifyLimits({
      connectionVerification: {
        ok: true,
        status: 'verified',
        checkedAt: new Date().toISOString(),
        lastVerifiedAt: new Date().toISOString(),
        lastSuccessfulVerificationAt: new Date().toISOString(),
        lastFailedVerificationAt: null,
        verificationLatencyMs: 120,
        readOnlyVerificationCount: 1,
        storageBackend: 'postgresql',
        tokenValid: true,
        planId: 'FREE',
        monthlyUsageUsd: 4.95,
        maxMonthlyUsageUsd: 5.0,
        remainingAllowanceUsd: 0.05,
        maxConcurrentRuns: 5,
        dataRetentionDays: 7,
        approvedActorId: 'apify/instagram-profile-scraper',
        approvedActorAccessible: true,
        actorRunsStarted: 0,
        note: 'Verified',
      },
      membershipMaxResults: 4,
    });

    // Configured vs Effective strictly separated
    expect(configuredLimits.providerDailyBudgetUsd).toBe(1);
    expect(configuredLimits.globalDailyCapUsd).toBe(0.5);
    expect(effectiveLimits.dailyBudgetUsd).toBe(0.05); // Platform remaining allowance ($0.05) wins!
    expect(effectiveLimits.monthlyBudgetUsd).toBe(0.05);
    expect(effectiveLimits.maxCostPerRunUsd).toBe(0.05);
    expect(effectiveLimits.maxResultsPerRun).toBe(4); // Membership quota (4) wins over 10!

    const actorEff = computeEffectiveActorLimits(
      APIFY_APPROVED_ACTORS['apify/instagram-hashtag-scraper'],
      effectiveLimits
    );
    expect(actorEff.effectiveMaxResults).toBe(4);
    expect(actorEff.effectiveMaxCostPerRunUsd).toBe(0.05);
  });

  it('prevents concurrent requests from racing past daily budget exhaustion via atomic in-flight reservation', async () => {
    process.env.PROVIDER_APIFY_ENABLED = 'true';
    process.env.APIFY_API_TOKEN = TEST_FAKE_TOKEN;
    process.env.APIFY_DAILY_BUDGET_USD = '0.003'; // Enough for 1 profile lookup (~$0.0026), NOT 2!
    process.env.APIFY_MONTHLY_BUDGET_USD = '4';
    process.env.APIFY_MAX_COST_PER_RUN_USD = '0.10';
    process.env.APIFY_MAX_RESULTS_PER_RUN = '10';

    const slowFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      await new Promise((r) => setTimeout(r, 35));
      if (url.includes('/runs')) {
        return jsonResponse({ data: { id: 'run_conc', status: 'SUCCEEDED', defaultDatasetId: 'ds_conc', usageTotalUsd: 0.0026 } });
      }
      return jsonResponse([{ username: 'handle_one', followersCount: 100 }]);
    });

    const [r1, r2] = await Promise.all([
      executeApprovedApifyActorRun({
        actorId: 'apify/instagram-profile-scraper',
        input: { usernames: ['handle_one'] },
        schema: apifyProfileDatasetSchema,
        maxResults: 1,
        bypassDistributedStore: true,
        fetchImpl: slowFetch as unknown as typeof fetch,
      }),
      executeApprovedApifyActorRun({
        actorId: 'apify/instagram-profile-scraper',
        input: { usernames: ['handle_two'] },
        schema: apifyProfileDatasetSchema,
        maxResults: 1,
        bypassDistributedStore: true,
        fetchImpl: slowFetch as unknown as typeof fetch,
      }),
    ]);

    const outcomes = [r1, r2];
    expect(outcomes.filter((r) => r.ok)).toHaveLength(1);
    expect(outcomes.filter((r) => !r.ok && r.httpStatus === 429)).toHaveLength(1);
  });

  it('keeps Controlled Pilot strictly locked until commercial governance checks and owner approval are complete', () => {
    process.env.APIFY_API_TOKEN = TEST_FAKE_TOKEN;
    process.env.PROVIDER_APIFY_ENABLED = 'false';
    process.env.APIFY_MAX_COST_PER_RUN_USD = '0.10';
    process.env.APIFY_MAX_RESULTS_PER_RUN = '10';

    const locked = evaluateApifyPilotGate({
      actorRole: 'super_admin',
      providerApprovals: {},
      testHandles: ['handle1'],
      costConfirmed: true,
    });
    expect(locked.allowed).toBe(false);
    expect(locked.maxProfiles).toBe(5);
    expect(locked.maxResultsPerRun).toBe(10);
    expect(locked.maxCostPerRunUsd).toBe(0.1);
    expect(locked.missingGates.some((m) => m.includes('PROVIDER_APIFY_ENABLED'))).toBe(true);
    expect(locked.missingGates.some((m) => m.includes('governance checklist'))).toBe(true);

    // Non-super-admin or > 5 handles or unconfirmed cost MUST also be blocked
    const rejected = evaluateApifyPilotGate({
      actorRole: 'analyst',
      testHandles: ['a', 'b', 'c', 'd', 'e', 'f'],
      costConfirmed: false,
      proposedMaxResults: 15,
      proposedMaxCostUsd: 0.25,
    });
    expect(rejected.allowed).toBe(false);
    expect(rejected.missingGates.some((m) => m.includes('Super Admin'))).toBe(true);
    expect(rejected.missingGates.some((m) => m.includes('1 and 5'))).toBe(true);
    expect(rejected.missingGates.some((m) => m.includes('maximum 10 results'))).toBe(true);
    expect(rejected.missingGates.some((m) => m.includes('maximum $0.10'))).toBe(true);
    expect(rejected.missingGates.some((m) => m.includes('cost confirmation'))).toBe(true);
  });

  it('enforces webhook size limit, header-only secret auth, timestamp drift, and duplicate event deduplication on /api/webhooks/apify', async () => {
    resetApifyWebhookReplayCacheForTests();
    const secret = 'apify-webhook-prod-secret-0123456789abcdef';
    process.env.APIFY_WEBHOOK_SECRET = secret;

    // 1. Oversized payload (> 256 KB) -> 413
    const hugeBody = 'x'.repeat(260 * 1024);
    const oversizedReq = new NextRequest('https://instagram1-beta.vercel.app/api/webhooks/apify', {
      method: 'POST',
      headers: { authorization: `Bearer ${secret}`, 'content-type': 'application/json' },
      body: hugeBody,
    });
    expect((await apifyWebhookPost(oversizedReq)).status).toBe(413);

    // 2. Query-string secret rejected -> 401
    const queryLeakReq = new NextRequest(
      `https://instagram1-beta.vercel.app/api/webhooks/apify?secret=${secret}`,
      {
        method: 'POST',
        headers: { authorization: `Bearer ${secret}`, 'content-type': 'application/json' },
        body: JSON.stringify({ eventType: 'TEST' }),
      }
    );
    expect((await apifyWebhookPost(queryLeakReq)).status).toBe(401);

    // 3. Stale timestamp (> 5 min old) -> 401
    const staleReq = new NextRequest('https://instagram1-beta.vercel.app/api/webhooks/apify', {
      method: 'POST',
      headers: { authorization: `Bearer ${secret}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        eventType: 'ACTOR.RUN.SUCCEEDED',
        createdAt: new Date(Date.now() - 10 * 60 * 1000).toISOString(),
        resource: { id: 'run_stale_1', status: 'SUCCEEDED', usageTotalUsd: 0.0026 },
      }),
    });
    expect((await apifyWebhookPost(staleReq)).status).toBe(401);

    // 4. Valid event accepted & duplicate dispatch deduplicated
    const validPayload = JSON.stringify({
      eventType: 'ACTOR.RUN.SUCCEEDED',
      createdAt: new Date().toISOString(),
      resource: { id: 'run_ok_42', status: 'SUCCEEDED', defaultDatasetId: 'ds_42', usageTotalUsd: 0.0026 },
    });
    const req1 = new NextRequest('https://instagram1-beta.vercel.app/api/webhooks/apify', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${secret}`,
        'content-type': 'application/json',
        'x-apify-webhook-dispatch-id': 'disp_unique_42',
      },
      body: validPayload,
    });
    const res1 = await apifyWebhookPost(req1);
    const body1 = await res1.json();
    expect(res1.status).toBe(200);
    expect(body1.ok).toBe(true);
    expect(body1.deduplicated).toBe(false);

    const req2 = new NextRequest('https://instagram1-beta.vercel.app/api/webhooks/apify', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${secret}`,
        'content-type': 'application/json',
        'x-apify-webhook-dispatch-id': 'disp_unique_42',
      },
      body: validPayload,
    });
    const res2 = await apifyWebhookPost(req2);
    const body2 = await res2.json();
    expect(res2.status).toBe(200);
    expect(body2.deduplicated).toBe(true);
  });

  it('enforces atomic distributed PostgreSQL budget reservations, idempotency, settlement, refund, expired recovery, and kill switches across instances', async () => {
    process.env.APIFY_DAILY_BUDGET_USD = '1';
    process.env.APIFY_MONTHLY_BUDGET_USD = '4';

    // Simulated serialized PostgreSQL transaction harness honoring pg_advisory_xact_lock
    interface FakeBudgetRow {
      scope: string;
      dailyBudgetUsd: number;
      monthlyBudgetUsd: number;
      killSwitchActive: boolean;
    }
    interface FakeMetricRow {
      id: string;
      metricName: string;
      value: number;
      unit: string;
      labels: Record<string, unknown>;
      recordedAt: Date;
    }

    const budgets = new Map<string, FakeBudgetRow>();
    const metrics: FakeMetricRow[] = [];
    let lockChain: Promise<void> = Promise.resolve();

    const makeFakePrisma = (): PrismaClient =>
      ({
        $transaction: async <R>(fn: (tx: unknown) => Promise<R>): Promise<R> => {
          const prev = lockChain;
          let release!: () => void;
          lockChain = new Promise<void>((resolve) => {
            release = resolve;
          });
          await prev;
          try {
            const tx = {
              $executeRaw: async () => 1,
              costBudget: {
                findUnique: async ({ where }: { where: { scope: string } }) =>
                  budgets.get(where.scope) ?? null,
              },
              operationalMetric: {
                findMany: async ({
                  where,
                }: {
                  where?: {
                    metricName?: string;
                    recordedAt?: { gte?: Date };
                    labels?: { path?: string[]; equals?: unknown };
                  };
                }) =>
                  metrics.filter((m) => {
                    if (where?.metricName && m.metricName !== where.metricName) return false;
                    if (where?.recordedAt?.gte && m.recordedAt < where.recordedAt.gte) return false;
                    if (where?.labels?.path?.[0]) {
                      const key = where.labels.path[0];
                      if (m.labels[key] !== where.labels.equals) return false;
                    }
                    return true;
                  }),
                create: async ({
                  data,
                }: {
                  data: {
                    metricName: string;
                    value: number;
                    unit?: string;
                    labels?: Record<string, unknown>;
                    recordedAt?: Date;
                  };
                }) => {
                  const row: FakeMetricRow = {
                    id: `m_${metrics.length + 1}`,
                    metricName: data.metricName,
                    value: Number(data.value),
                    unit: data.unit ?? 'usd',
                    labels: (data.labels ?? {}) as Record<string, unknown>,
                    recordedAt: data.recordedAt ?? new Date(),
                  };
                  metrics.push(row);
                  return row;
                },
              },
            };
            return await fn(tx);
          } finally {
            release();
          }
        },
      }) as unknown as PrismaClient;

    // Two distinct simulated Vercel serverless instances sharing the same PostgreSQL DB
    const instanceA = makeFakePrisma();
    const instanceB = makeFakePrisma();

    // 1. Cross-instance concurrent requests racing against $1.00 Apify daily cap (even while Global cap is $15)
    const [resA, resB] = await Promise.all([
      reserveDistributedApiBudget({
        providerId: APIFY_PROVIDER_ID,
        estimatedCostUsd: 0.65,
        idempotencyKey: 'idem-concurrent-a',
        client: instanceA,
      }),
      reserveDistributedApiBudget({
        providerId: APIFY_PROVIDER_ID,
        estimatedCostUsd: 0.65,
        idempotencyKey: 'idem-concurrent-b',
        client: instanceB,
      }),
    ]);

    const allowedList = [resA, resB].filter((r) => r.allowed);
    const blockedList = [resA, resB].filter((r) => !r.allowed);
    expect(allowedList).toHaveLength(1);
    expect(blockedList).toHaveLength(1);
    expect(allowedList[0]?.providerDailyCapUsd).toBe(1);
    expect(allowedList[0]?.providerMonthlyCapUsd).toBe(4);
    expect(blockedList[0]?.reason).toMatch(/apify_public_instagram.*daily budget cap/i);

    // 2. Idempotency protection: retrying the winner's idempotencyKey never double-charges
    const winner = allowedList[0]!;
    const winnerIdemKey = resA.allowed ? 'idem-concurrent-a' : 'idem-concurrent-b';
    const replay = await reserveDistributedApiBudget({
      providerId: APIFY_PROVIDER_ID,
      estimatedCostUsd: 0.65,
      idempotencyKey: winnerIdemKey,
      client: instanceB,
    });
    expect(replay.allowed).toBe(true);
    expect(replay.deduplicated).toBe(true);
    expect(replay.reservationId).toBe(winner.reservationId);

    // 3. Settlement & idempotent refund: settle $0.65 reserved -> $0.10 actual (refunds -$0.55)
    const settled = await reconcileApiSpendReservation({
      providerId: APIFY_PROVIDER_ID,
      reservedUsd: 0.65,
      actualUsd: 0.1,
      outcome: 'settled',
      reservationId: winner.reservationId,
      idempotencyKey: winnerIdemKey,
      client: instanceA,
    });
    expect(settled.recorded).toBe(true);
    expect(settled.deltaUsd).toBe(-0.55);

    // Second reconciliation on same reservationId is a strict no-op (prevents double-refund)
    const dupSettle = await reconcileApiSpendReservation({
      providerId: APIFY_PROVIDER_ID,
      reservedUsd: 0.65,
      actualUsd: 0.1,
      outcome: 'settled',
      reservationId: winner.reservationId,
      client: instanceB,
    });
    expect(dupSettle.recorded).toBe(false);
    expect(dupSettle.alreadyReconciled).toBe(true);

    // 4. Expired reservation recovery: crashed instance leaves an un-reconciled reservation with 60ms TTL
    const leaked = await reserveDistributedApiBudget({
      providerId: APIFY_PROVIDER_ID,
      estimatedCostUsd: 0.85,
      idempotencyKey: 'idem-crashed-instance',
      reservationTtlMs: 60,
      client: instanceA,
    });
    expect(leaked.allowed).toBe(true);
    expect(leaked.providerDailySpentUsd).toBeCloseTo(0.95, 4);

    // Before TTL expires, another $0.20 exceeds the $1.00 daily cap
    const blockedBeforeExpiry = await reserveDistributedApiBudget({
      providerId: APIFY_PROVIDER_ID,
      estimatedCostUsd: 0.2,
      idempotencyKey: 'idem-before-expiry',
      client: instanceB,
    });
    expect(blockedBeforeExpiry.allowed).toBe(false);

    // Wait past TTL -> expired reservation is automatically recovered!
    await new Promise((r) => setTimeout(r, 90));
    const recovery = await recoverExpiredDistributedReservations(instanceB);
    expect(recovery.recoveredCount).toBe(1);
    expect(recovery.recoveredUsd).toBeCloseTo(0.85, 4);

    // Budget is restored: $0.20 now succeeds cleanly
    const afterRecovery = await reserveDistributedApiBudget({
      providerId: APIFY_PROVIDER_ID,
      estimatedCostUsd: 0.2,
      idempotencyKey: 'idem-after-recovery',
      client: instanceB,
    });
    expect(afterRecovery.allowed).toBe(true);
    expect(afterRecovery.providerDailySpentUsd).toBeCloseTo(0.3, 4);

    // 5. Remaining platform allowance ($0.05) overrides higher daily/monthly caps
    const platformCapped = await reserveDistributedApiBudget({
      providerId: APIFY_PROVIDER_ID,
      estimatedCostUsd: 0.1,
      remainingPlatformAllowanceUsd: 0.05,
      client: instanceA,
    });
    expect(platformCapped.allowed).toBe(false);
    expect(platformCapped.providerDailyCapUsd).toBe(0.05);

    // 6. Provider & Global emergency shutdown persisted in cost_budgets block all instances
    budgets.set(`provider:${APIFY_PROVIDER_ID}`, {
      scope: `provider:${APIFY_PROVIDER_ID}`,
      dailyBudgetUsd: 1,
      monthlyBudgetUsd: 4,
      killSwitchActive: true,
    });
    const providerHalted = await reserveDistributedApiBudget({
      providerId: APIFY_PROVIDER_ID,
      estimatedCostUsd: 0.01,
      client: instanceB,
    });
    expect(providerHalted.allowed).toBe(false);
    expect(providerHalted.reason).toMatch(/kill switch/i);

    budgets.delete(`provider:${APIFY_PROVIDER_ID}`);
    budgets.set('global_api', {
      scope: 'global_api',
      dailyBudgetUsd: 15,
      monthlyBudgetUsd: 200,
      killSwitchActive: true,
    });
    const globalHalted = await reserveDistributedApiBudget({
      providerId: APIFY_PROVIDER_ID,
      estimatedCostUsd: 0.01,
      client: instanceA,
    });
    expect(globalHalted.allowed).toBe(false);
    expect(globalHalted.reason).toMatch(/Global API emergency kill switch/i);
  });

  it('prevents governance checklist completion alone from bypassing separate owner pilot authorization and blocks unauthenticated pilot API requests with HTTP 401', async () => {
    process.env.APIFY_API_TOKEN = TEST_FAKE_TOKEN;
    process.env.PROVIDER_APIFY_ENABLED = 'true';
    process.env.APIFY_CONTROLLED_PILOT_AUTHORIZED = 'false';

    // Even with ALL 10 governance checks approved AND provider enabled, pilot remains locked!
    const allTenApproved = Object.fromEntries(
      PROVIDER_ACTIVATION_CHECKLIST_ITEMS.map((item) => [item.key, true])
    );
    const gateWithoutSeparateOwnerAuth = evaluateApifyPilotGate({
      actorRole: 'super_admin',
      providerApprovals: allTenApproved,
      testHandles: ['authorized_test'],
      costConfirmed: true,
      proposedMaxResults: 1,
      proposedMaxCostUsd: 0.1,
    });
    expect(gateWithoutSeparateOwnerAuth.allowed).toBe(false);
    expect(gateWithoutSeparateOwnerAuth.separateOwnerPilotAuthorized).toBe(false);
    expect(gateWithoutSeparateOwnerAuth.approvalsCompletedCount).toBe(10);
    expect(
      gateWithoutSeparateOwnerAuth.missingGates.some((g) =>
        g.includes('APIFY_CONTROLLED_PILOT_AUTHORIZED')
      )
    ).toBe(true);

    // Unauthenticated direct POST to /api/admin/actions apify_pilot_run MUST return 401
    const unauthReq = new NextRequest('https://instagram1-beta.vercel.app/api/admin/actions', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: 'https://instagram1-beta.vercel.app',
      },
      body: JSON.stringify({
        type: 'apify_pilot_run',
        handles: ['authorized_test'],
        maxResults: 1,
        maxCostPerRunUsd: 0.1,
        costConfirmed: true,
      }),
    });
    const unauthRes = await adminActionsPost(unauthReq);
    expect([401, 403]).toContain(unauthRes.status);
  });
});
