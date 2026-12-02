import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import {
  fetchClientSession,
  invalidateClientSessionCache,
} from '@/lib/auth/client-session';
import {
  invalidateConfiguredPlansCache,
  loadConfiguredPlans,
} from '@/lib/entitlements/service';
import { buildBreadcrumbJsonLd } from '@/lib/seo/metadata';
import { THEME_INIT_SCRIPT } from '@/lib/theme/resolve';
import robots from '@/app/robots';
import sitemap from '@/app/sitemap';
import { SUPPORTED_LOCALES } from '@/i18n/config';

describe('Phase 9 Optimization & SEO/Performance Guarantees', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    invalidateClientSessionCache();
    invalidateConfiguredPlansCache();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('deduplicates concurrent /api/auth/session client calls and respects cache invalidation', async () => {
    let callCount = 0;
    globalThis.fetch = vi.fn(async () => {
      callCount += 1;
      return new Response(
        JSON.stringify({
          authenticated: false,
          user: null,
          profile: null,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as typeof fetch;

    const [a, b, c] = await Promise.all([
      fetchClientSession(),
      fetchClientSession(),
      fetchClientSession(),
    ]);

    expect(callCount).toBe(1);
    expect(a?.authenticated).toBe(false);
    expect(b?.authenticated).toBe(false);
    expect(c?.authenticated).toBe(false);

    // Subsequent call within TTL uses cached payload
    await fetchClientSession();
    expect(callCount).toBe(1);

    // Explicit invalidation triggers a fresh fetch (e.g., on login/logout)
    invalidateClientSessionCache();
    await fetchClientSession();
    expect(callCount).toBe(2);
  });

  it('loads valid configured membership plans cleanly without filesystem failures', async () => {
    const plans = await loadConfiguredPlans();
    expect(plans.length).toBeGreaterThanOrEqual(5);
    expect(plans.some((p) => p.code === 'free')).toBe(true);
    expect(plans.some((p) => p.code === 'agency')).toBe(true);
  });

  it('generates valid Schema.org BreadcrumbList JSON-LD for localized routes', () => {
    const jsonLd = buildBreadcrumbJsonLd('en', [
      { name: 'Home', path: '' },
      { name: 'Free Tools', path: '/tools' },
      { name: 'Instagram Engagement Calculator', path: '/instagram-engagement-calculator' },
    ]);

    expect(jsonLd['@context']).toBe('https://schema.org');
    expect(jsonLd['@type']).toBe('BreadcrumbList');
    expect(jsonLd.itemListElement).toHaveLength(3);
    expect(jsonLd.itemListElement[0]?.position).toBe(1);
    expect(jsonLd.itemListElement[2]?.item).toContain('/en/instagram-engagement-calculator');
  });

  it('robots() disallows private, auth, profile, dashboard, admin, and api routes', () => {
    const config = robots();
    const rule = Array.isArray(config.rules) ? config.rules[0] : config.rules;
    const rawDisallow = rule?.disallow;
    const disallow = Array.isArray(rawDisallow) ? rawDisallow : rawDisallow ? [rawDisallow] : [];

    expect(disallow).toContain('/api/');
    expect(disallow).toContain('/*/admin');
    expect(disallow).toContain('/*/dashboard');
    expect(disallow).toContain('/*/profile');
    expect(disallow).toContain('/*/login');
    expect(config.sitemap).toMatch(/\/sitemap\.xml$/);
  });

  it('sitemap() covers all 5 supported locales with hreflang alternates and x-default', () => {
    const entries = sitemap();
    expect(entries.length).toBeGreaterThanOrEqual(100);
    expect(entries.length % SUPPORTED_LOCALES.length).toBe(0);

    const enHome = entries.find((e) => e.url.endsWith('/en'));
    expect(enHome).toBeDefined();
    expect(enHome?.alternates?.languages?.['x-default']).toMatch(/\/en$/);
    expect(enHome?.alternates?.languages?.['pt-BR']).toMatch(/\/pt-BR$/);
  });

  it('THEME_INIT_SCRIPT keeps Light Mode default without OS prefers-color-scheme and syncs lang', () => {
    expect(THEME_INIT_SCRIPT).not.toContain('prefers-color-scheme');
    expect(THEME_INIT_SCRIPT).toContain("document.documentElement.classList.remove('dark')");
    expect(THEME_INIT_SCRIPT).toContain('document.documentElement.lang');
  });
});
