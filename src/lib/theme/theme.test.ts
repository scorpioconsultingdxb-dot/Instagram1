import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  isExplicitThemeValue,
  resolveExplicitTheme,
  THEME_INIT_SCRIPT,
  THEME_STORAGE_KEY,
} from './resolve';
import { createDefaultProfilePrefs, profilePatchSchema } from '@/lib/auth/profile-prefs';

describe('Default Light Mode Configuration & Explicit Theme Resolution', () => {
  it('defaults to Light Mode for null, undefined, empty, unknown, and legacy system values', () => {
    expect(resolveExplicitTheme(null)).toBe('light');
    expect(resolveExplicitTheme(undefined)).toBe('light');
    expect(resolveExplicitTheme('')).toBe('light');
    expect(resolveExplicitTheme('system')).toBe('light');
    expect(resolveExplicitTheme('auto')).toBe('light');
    expect(resolveExplicitTheme('light')).toBe('light');
  });

  it('activates Dark Mode ONLY when explicitly set to "dark"', () => {
    expect(resolveExplicitTheme('dark')).toBe('dark');
    expect(isExplicitThemeValue('dark')).toBe(true);
    expect(isExplicitThemeValue('light')).toBe(true);
    expect(isExplicitThemeValue('system')).toBe(false);
    expect(isExplicitThemeValue(null)).toBe(false);
  });

  it('never references prefers-color-scheme in the pre-hydration init script or global CSS', () => {
    expect(THEME_INIT_SCRIPT).not.toMatch(/prefers-color-scheme/i);
    expect(THEME_INIT_SCRIPT).not.toMatch(/matchMedia/i);
    expect(THEME_INIT_SCRIPT).toContain(THEME_STORAGE_KEY);
    expect(THEME_INIT_SCRIPT).toContain("stored === 'dark'");

    const globalsCss = readFileSync(join(process.cwd(), 'src/app/globals.css'), 'utf8');
    expect(globalsCss).not.toMatch(/prefers-color-scheme/i);
    expect(globalsCss).toContain('@custom-variant dark (&:where(.dark, .dark *));');
    expect(globalsCss).toContain('color-scheme: light;');

    const providerSrc = readFileSync(
      join(process.cwd(), 'src/components/theme/ThemeProvider.tsx'),
      'utf8'
    );
    expect(providerSrc).not.toMatch(/prefers-color-scheme/i);
    expect(providerSrc).not.toMatch(/matchMedia/i);
  });

  it('executes pre-hydration script deterministically in Light Mode even when OS prefers dark, and honors explicit dark selection', () => {
    const runInitScript = (initialStorage: Record<string, string>) => {
      const store = new Map<string, string>(Object.entries(initialStorage));
      const classes = new Set<string>();
      const attrs = new Map<string, string>();
      const fakeDocument = {
        documentElement: {
          classList: {
            add: (c: string) => classes.add(c),
            remove: (c: string) => classes.delete(c),
          },
          setAttribute: (k: string, v: string) => attrs.set(k, v),
        },
      };
      const fakeLocalStorage = {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => store.set(k, v),
      };
      // Simulate OS dark mode active in browser — script MUST ignore it!
      const fakeWindow = {
        matchMedia: () => ({ matches: true }),
      };

      const fn = new Function('localStorage', 'document', 'window', THEME_INIT_SCRIPT);
      fn(fakeLocalStorage, fakeDocument, fakeWindow);
      return {
        isDark: classes.has('dark'),
        storedTheme: store.get(THEME_STORAGE_KEY) ?? null,
        accent: attrs.get('data-accent') ?? null,
      };
    };

    // First-time visitor on OS Dark Mode device -> Light Mode!
    expect(runInitScript({})).toEqual({ isDark: false, storedTheme: null, accent: null });

    // Legacy 'system' visitor on OS Dark Mode device -> Light Mode & migrated to 'light'!
    expect(runInitScript({ [THEME_STORAGE_KEY]: 'system' })).toEqual({
      isDark: false,
      storedTheme: 'light',
      accent: null,
    });

    // Explicit Light visitor -> Light Mode!
    expect(runInitScript({ [THEME_STORAGE_KEY]: 'light' })).toEqual({
      isDark: false,
      storedTheme: 'light',
      accent: null,
    });

    // Explicit Dark visitor -> Dark Mode immediately before first paint (zero flicker)!
    expect(runInitScript({ [THEME_STORAGE_KEY]: 'dark', viewora_accent: 'cyan' })).toEqual({
      isDark: true,
      storedTheme: 'dark',
      accent: 'cyan',
    });
  });

  it('defaults new authenticated profile preferences to Light Mode and normalizes legacy system patches to light', () => {
    const defaults = createDefaultProfilePrefs();
    expect(defaults.themePreference).toBe('light');

    const parsedDark = profilePatchSchema.parse({ themePreference: 'dark' });
    expect(parsedDark.themePreference).toBe('dark');

    const parsedLight = profilePatchSchema.parse({ themePreference: 'light' });
    expect(parsedLight.themePreference).toBe('light');

    const parsedLegacySystem = profilePatchSchema.parse({ themePreference: 'system' });
    expect(parsedLegacySystem.themePreference).toBe('light');
  });
});
