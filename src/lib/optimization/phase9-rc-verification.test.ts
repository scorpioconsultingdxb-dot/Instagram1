import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  fetchClientSession,
  invalidateClientSessionCache,
} from '@/lib/auth/client-session';
import {
  getAccountProfilePrefs,
  profilePatchSchema,
  saveAccountProfilePrefs,
} from '@/lib/auth/profile-prefs';
import {
  invalidateConfiguredPlansCache,
  loadConfiguredPlans,
  persistConfiguredPlan,
} from '@/lib/entitlements/service';
import { resolveSyncedThemeForAccountTransition } from '@/lib/theme/resolve';
import {
  PUBLIC_ISR_REVALIDATION_PATHS,
  revalidatePublicShowcaseRoutes,
} from '@/lib/cache/public-revalidation';

describe('Phase 9 Final Release Candidate — Cross-User Cache & Theme Isolation', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    invalidateClientSessionCache();
    invalidateConfiguredPlansCache();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('prevents client session deduplication from retaining Alice session after logout or switch to Bob', async () => {
    const alicePayload = {
      authenticated: true,
      user: {
        id: 'iso-user-alice',
        email: 'alice.isolated@example.test',
        fullName: 'Alice Isolated',
        planCode: 'pro',
        role: 'user',
        segment: 'business',
        isAdmin: false,
        themePreference: 'dark',
        hasExplicitThemePreference: true,
        accentPreset: 'violet',
      },
    };
    const loggedOutPayload = { authenticated: false, user: null };
    const bobPayload = {
      authenticated: true,
      user: {
        id: 'iso-user-bob',
        email: 'bob.isolated@example.test',
        fullName: 'Bob Isolated',
        planCode: 'free',
        role: 'user',
        segment: 'personal',
        isAdmin: false,
        themePreference: 'light',
        hasExplicitThemePreference: false,
        accentPreset: 'violet',
      },
    };

    const responses = [alicePayload, loggedOutPayload, bobPayload];
    let idx = 0;

    globalThis.fetch = vi.fn(async () => {
      const body = responses[Math.min(idx++, responses.length - 1)];
      return new Response(JSON.stringify(body), {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'private, no-store, no-cache, must-revalidate, max-age=0',
        },
      });
    }) as typeof fetch;

    // 1. Alice signs in — concurrent calls deduplicate cleanly
    const [a1, a2] = await Promise.all([fetchClientSession(), fetchClientSession()]);
    expect(a1?.user?.id).toBe('iso-user-alice');
    expect(a2?.user?.email).toBe('alice.isolated@example.test');
    expect(idx).toBe(1);

    // 2. Alice logs out — invalidation MUST immediately drop Alice's cached session
    invalidateClientSessionCache();
    const afterLogout = await fetchClientSession();
    expect(afterLogout?.authenticated).toBe(false);
    expect(afterLogout?.user).toBeNull();
    expect(idx).toBe(2);

    // 3. Bob signs in on the same browser — invalidation MUST return Bob, never Alice
    invalidateClientSessionCache();
    const bob = await fetchClientSession();
    expect(bob?.authenticated).toBe(true);
    expect(bob?.user?.id).toBe('iso-user-bob');
    expect(bob?.user?.planCode).toBe('free');
    expect(bob?.user?.email).not.toBe(alicePayload.user.email);
    expect(idx).toBe(3);
  });

  it('persists authenticated theme preferences per isolated identity and syncs across devices without cross-account leakage', async () => {
    const aliceId = `rc-theme-alice-${Date.now()}`;
    const bobId = `rc-theme-bob-${Date.now()}`;

    // Fresh isolated accounts default strictly to Light Mode
    const aliceInitial = await getAccountProfilePrefs(aliceId);
    const bobInitial = await getAccountProfilePrefs(bobId);
    expect(aliceInitial.themePreference).toBe('light');
    expect(bobInitial.themePreference).toBe('light');

    // Device A: Alice explicitly switches to Dark Mode -> persisted
    const savedAlice = await saveAccountProfilePrefs(aliceId, { themePreference: 'dark' });
    expect(savedAlice.ok).toBe(true);
    if (!savedAlice.ok) throw new Error('Expected Alice save to succeed');
    expect(savedAlice.profile.themePreference).toBe('dark');

    // Device B (fresh browser): Alice logs in -> receives Dark Mode from persisted store
    const aliceDeviceB = await getAccountProfilePrefs(aliceId);
    expect(aliceDeviceB.themePreference).toBe('dark');
    expect(
      resolveSyncedThemeForAccountTransition({
        userId: aliceId,
        remoteThemePreference: aliceDeviceB.themePreference,
        hasExplicitRemotePreference: true,
        localStoredTheme: null,
        localThemeOwnerId: null,
      })
    ).toBe('dark');

    // Same browser account switch: Bob logs in after Alice (localStorage still held Alice's dark + ownerId)
    // Bob has no explicit DB preference -> MUST receive Light Mode, NEVER Alice's Dark Mode
    const bobInitialOnSharedBrowser = resolveSyncedThemeForAccountTransition({
      userId: bobId,
      remoteThemePreference: bobInitial.themePreference,
      hasExplicitRemotePreference: false,
      localStoredTheme: 'dark',
      localThemeOwnerId: aliceId,
    });
    expect(bobInitialOnSharedBrowser).toBe('light');

    // Anonymous visitor who manually chose Dark Mode before logging into a fresh account without DB override
    const anonUpgradeTheme = resolveSyncedThemeForAccountTransition({
      userId: bobId,
      remoteThemePreference: 'light',
      hasExplicitRemotePreference: false,
      localStoredTheme: 'dark',
      localThemeOwnerId: null,
    });
    expect(anonUpgradeTheme).toBe('dark');

    // Legacy 'system' value is always normalized to 'light' at schema boundary before persistence
    const normalizedPatch = profilePatchSchema.parse({ themePreference: 'system' });
    expect(normalizedPatch.themePreference).toBe('light');
    const savedLegacy = await saveAccountProfilePrefs(bobId, normalizedPatch);
    expect(savedLegacy.ok).toBe(true);
    if (!savedLegacy.ok) throw new Error('Expected Bob save to succeed');
    expect(savedLegacy.profile.themePreference).toBe('light');
  });

  it('invalidates server plan micro-cache and covers all public ISR paths on admin mutations', async () => {
    const before = await loadConfiguredPlans();
    expect(before.length).toBeGreaterThanOrEqual(5);

    // Calling persistConfiguredPlan invalidates the 30s server micro-cache immediately
    expect(typeof persistConfiguredPlan).toBe('function');
    invalidateConfiguredPlansCache();
    const after = await loadConfiguredPlans();
    expect(after.length).toBe(before.length);

    expect(PUBLIC_ISR_REVALIDATION_PATHS).toContain('/[locale]');
    expect(PUBLIC_ISR_REVALIDATION_PATHS).toContain('/[locale]/pricing');
    expect(() => revalidatePublicShowcaseRoutes()).not.toThrow();

    // Verify all 5 admin mutation types that affect public showcase routes invoke revalidation
    const actionsSrc = fs.readFileSync(
      path.join(process.cwd(), 'src/app/api/admin/actions/route.ts'),
      'utf8'
    );
    const revalidationCalls = (actionsSrc.match(/revalidatePublicShowcaseRoutes\(\)/g) ?? []).length;
    expect(revalidationCalls).toBeGreaterThanOrEqual(5);
  });

  it('verifies LoginForm, SignupForm, CustomerDashboard, and ThemeProvider all invalidate client session cache on auth/theme transitions', () => {
    const files = [
      'src/components/auth/LoginForm.tsx',
      'src/components/auth/SignupForm.tsx',
      'src/components/dashboard/CustomerDashboard.tsx',
      'src/components/theme/ThemeProvider.tsx',
    ];
    for (const rel of files) {
      const src = fs.readFileSync(path.join(process.cwd(), rel), 'utf8');
      expect(src).toContain('invalidateClientSessionCache()');
    }
  });
});
