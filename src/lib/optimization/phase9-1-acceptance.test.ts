import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';
import { isPrivateLocalizedPath, middleware } from '@/middleware';
import { revalidatePublicShowcaseRoutes } from '@/lib/cache/public-revalidation';
import { POST as logoutPost } from '@/app/api/auth/logout/route';
import {
  resolveExplicitTheme,
  THEME_INIT_SCRIPT,
  THEME_STORAGE_KEY,
} from '@/lib/theme/resolve';
import { classifyModuleLoadError } from '@/lib/dashboard/chunk-recovery';
import { SUPPORTED_LOCALES } from '@/i18n/config';

const ROOT = process.cwd();

function readSrc(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

describe('Phase 9.1 — Public Cache Security, Theme Persistence & Dashboard Code Splitting', () => {
  describe('Task 3 — Public Cache Security & Private Route Isolation', () => {
    it('applies private, no-store, no-cache headers and Vary: Cookie to all private localized routes in middleware', () => {
      const privatePaths = [
        '/en/dashboard',
        '/pt-BR/dashboard/profile',
        '/de/admin',
        '/es/admin/users',
        '/fr/login',
        '/en/register',
        '/en/onboarding',
        '/en/checkout',
      ];

      for (const p of privatePaths) {
        expect(isPrivateLocalizedPath(p)).toBe(true);
        const req = new NextRequest(`http://127.0.0.1:3098${p}`);
        const res = middleware(req);
        const cc = res.headers.get('cache-control') ?? '';
        expect(cc).toContain('private');
        expect(cc).toContain('no-store');
        expect(cc).toContain('no-cache');
        expect(cc).toContain('must-revalidate');
        expect(res.headers.get('pragma')).toBe('no-cache');
        expect(res.headers.get('vary')).toContain('Cookie');
      }
    });

    it('keeps public cacheable showcase routes free of forced no-store middleware overrides', () => {
      const publicPaths = [
        '/en',
        '/pt-BR',
        '/es',
        '/fr',
        '/de',
        '/en/pricing',
        '/en/tools',
        '/en/instagram-engagement-calculator',
      ];

      for (const p of publicPaths) {
        expect(isPrivateLocalizedPath(p)).toBe(false);
        const req = new NextRequest(`http://127.0.0.1:3098${p}`);
        const res = middleware(req);
        expect(res.headers.get('cache-control')).toBeNull();
      }
    });

    it('ensures public ISR/SSG pages never read session cookies or personalized user state on the server', () => {
      const publicPages = [
        'src/app/[locale]/page.tsx',
        'src/app/[locale]/pricing/page.tsx',
        'src/app/[locale]/tools/page.tsx',
        'src/app/[locale]/tools/[slug]/page.tsx',
      ];

      for (const file of publicPages) {
        const src = readSrc(file);
        expect(src).not.toContain('getCurrentSessionUser');
        expect(src).not.toContain("from 'next/headers'");
      }
    });

    it('ensures authenticated dashboard, profile HQ, and admin server pages remain force-dynamic', () => {
      const privatePages = [
        'src/app/[locale]/dashboard/page.tsx',
        'src/app/[locale]/dashboard/profile/page.tsx',
        'src/app/[locale]/admin/page.tsx',
      ];

      for (const file of privatePages) {
        const src = readSrc(file);
        expect(src).toMatch(/export const dynamic\s*=\s*['"]force-dynamic['"]/);
      }
    });

    it('ensures private API endpoints explicitly return Cache-Control: private, no-store', () => {
      const privateApis = [
        'src/app/api/auth/session/route.ts',
        'src/app/api/auth/profile/route.ts',
        'src/app/api/dashboard/workspace/route.ts',
        'src/app/api/admin/overview/route.ts',
        'src/app/api/auth/logout/route.ts',
      ];

      for (const file of privateApis) {
        const src = readSrc(file);
        expect(src).toContain('private, no-store');
      }
    });

    it('logout endpoint enforces CSRF origin protection and source expires all session cookies with private, no-store headers', async () => {
      // Cross-origin CSRF attack must be rejected with 403
      const badReq = new NextRequest('http://localhost:3000/api/auth/logout', {
        method: 'POST',
        headers: { origin: 'https://evil.example' },
      });
      const rejected = await logoutPost(badReq);
      expect(rejected.status).toBe(403);

      // Logout implementation expires all session cookie variants and sets Cache-Control: private, no-store
      const logoutSrc = readSrc('src/app/api/auth/logout/route.ts');
      expect(logoutSrc).toContain('buildSessionCookieOptions(0)');
      expect(logoutSrc).toContain('SESSION_COOKIE_NAME');
      expect(logoutSrc).toContain('LOCAL_SESSION_COOKIE');
      expect(logoutSrc).toContain('private, no-store, no-cache, must-revalidate');
    });

    it('public cache revalidation helper handles out-of-request test context safely and is wired to admin mutations', () => {
      expect(() => revalidatePublicShowcaseRoutes()).not.toThrow();
      const adminActions = readSrc('src/app/api/admin/actions/route.ts');
      expect(adminActions).toContain('revalidatePublicShowcaseRoutes()');
    });
  });

  describe('Task 4 — Theme Persistence & Zero-Flicker Cross-Locale Acceptance', () => {
    it('enforces default Light Mode and syncs document.documentElement.lang across all 5 locales even when OS prefers dark', () => {
      for (const locale of SUPPORTED_LOCALES) {
        const store = new Map<string, string>();
        const classes = new Set<string>(['dark']);
        const attrs = new Map<string, string>();
        const docEl = {
          lang: 'en',
          classList: {
            add: (c: string) => classes.add(c),
            remove: (c: string) => classes.delete(c),
          },
          setAttribute: (k: string, v: string) => attrs.set(k, v),
        };
        vm.runInNewContext(THEME_INIT_SCRIPT, {
          location: { pathname: `/${locale}/pricing` },
          document: { documentElement: docEl },
          localStorage: {
            getItem: (k: string) => store.get(k) ?? null,
            setItem: (k: string, v: string) => store.set(k, v),
          },
          window: {
            matchMedia: () => ({ matches: true }),
          },
        });

        expect(docEl.lang).toBe(locale);
        expect(classes.has('dark')).toBe(false);
      }
    });

    it('preserves explicit dark selection across navigation/refresh and rejects implicit OS dark overrides', () => {
      expect(resolveExplicitTheme(null)).toBe('light');
      expect(resolveExplicitTheme('system')).toBe('light');
      expect(resolveExplicitTheme('dark')).toBe('dark');
      expect(resolveExplicitTheme('light')).toBe('light');

      const store = new Map<string, string>([[THEME_STORAGE_KEY, 'dark']]);
      const classes = new Set<string>();
      vm.runInNewContext(THEME_INIT_SCRIPT, {
        location: { pathname: '/de/admin' },
        document: {
          documentElement: {
            lang: 'en',
            classList: {
              add: (c: string) => classes.add(c),
              remove: (c: string) => classes.delete(c),
            },
            setAttribute: () => undefined,
          },
        },
        localStorage: {
          getItem: (k: string) => store.get(k) ?? null,
          setItem: (k: string, v: string) => store.set(k, v),
        },
      });
      expect(classes.has('dark')).toBe(true);
    });
  });

  describe('Task 5 — Dashboard Lazy-Loading & Chunk Error Recovery Acceptance', () => {
    it('classifies ChunkLoadError and dynamic import network errors for targeted recovery UI', () => {
      const chunkErr = new Error('Loading chunk 4646 failed.');
      chunkErr.name = 'ChunkLoadError';
      expect(classifyModuleLoadError(chunkErr)).toEqual({
        hasError: true,
        isChunkError: true,
      });

      const fetchErr = new Error('Failed to fetch dynamically imported module');
      expect(classifyModuleLoadError(fetchErr)).toEqual({
        hasError: true,
        isChunkError: true,
      });

      const renderErr = new Error('Unexpected null property');
      expect(classifyModuleLoadError(renderErr)).toEqual({
        hasError: true,
        isChunkError: false,
      });
    });

    it('wraps all 12 dynamically code-split dashboard modules in ModuleErrorBoundary with stable skeleton loading', () => {
      const dashboardSrc = readSrc('src/components/dashboard/CustomerDashboard.tsx');
      const expectedDynamicModules = [
        'AnalyticsVisualizations',
        'AiIntelligenceStudio',
        'SavedProfilesModule',
        'CompetitorStudio',
        'NotificationsSupportModule',
        'ActivityCalendarModule',
        'ReportsLibraryModule',
        'ResearchProModule',
        'ReportBuilderModule',
        'AgencyCollaborationModule',
        'AutomationCenterModule',
        'ReferralGrowthModule',
      ];
      for (const mod of expectedDynamicModules) {
        expect(dashboardSrc).toContain(`const ${mod} = dynamic(`);
      }
      expect(dashboardSrc).toContain('<ModuleErrorBoundary');
      expect(dashboardSrc).toContain('DashboardModuleSkeleton');
    });
  });
});
