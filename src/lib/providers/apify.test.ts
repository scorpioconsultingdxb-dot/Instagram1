import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultApiGateway } from '@/lib/integrations';
import {
  APIFY_APPROVED_ACTORS,
  APIFY_PROVIDER_ID,
  ApifyPublicInstagramProvider,
  apifyProfileDatasetSchema,
  executeApprovedApifyActorRun,
  getApifyAdminSnapshot,
  getMaskedApifyTokenStatus,
  normalizeApifyProfileItem,
  resetApifyMetricsForTests,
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
    'APIFY_API_TOKEN',
    'APIFY_DAILY_BUDGET_USD',
    'APIFY_MONTHLY_BUDGET_USD',
    'APIFY_MAX_COST_PER_RUN_USD',
    'APIFY_MAX_RESULTS_PER_RUN',
    'APIFY_WEBHOOK_SECRET',
    'APIFY_POLL_INTERVAL_MS',
    'APIFY_MAX_RUN_WAIT_MS',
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
    expect(adminSnap.readinessState).toBe('disabled_by_flag');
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
});
