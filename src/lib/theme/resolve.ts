export type ExplicitTheme = 'light' | 'dark';
export type LegacyThemeInput = ExplicitTheme | 'system' | null | undefined;
export type AccentPreset = 'violet' | 'cyan' | 'emerald' | 'indigo';

export const THEME_STORAGE_KEY = 'viewora_theme';
export const THEME_OWNER_STORAGE_KEY = 'viewora_theme_owner';
export const ACCENT_STORAGE_KEY = 'viewora_accent';
export const THEME_COOKIE_NAME = 'viewora_theme';

/**
 * Resolves the authoritative theme when an authenticated session is synchronized
 * on a browser, preventing a previous user's Dark Mode preference from leaking
 * onto a different user on account switch.
 */
export function resolveSyncedThemeForAccountTransition(params: {
  userId: string;
  remoteThemePreference: unknown;
  hasExplicitRemotePreference: boolean;
  localStoredTheme: unknown;
  localThemeOwnerId: string | null;
}): ExplicitTheme {
  if (params.hasExplicitRemotePreference && isExplicitThemeValue(params.remoteThemePreference)) {
    return params.remoteThemePreference;
  }
  // If local storage holds a preference saved by a DIFFERENT authenticated user, never inherit it
  if (params.localThemeOwnerId && params.localThemeOwnerId !== params.userId) {
    return 'light';
  }
  return resolveExplicitTheme(params.localStoredTheme);
}

/**
 * Resolves any stored, database, or legacy theme value strictly into an explicit
 * `'light'` or `'dark'` choice.
 *
 * Viewora policy:
 * - Light Mode is ALWAYS the default for new users and anonymous visitors.
 * - OS / browser `prefers-color-scheme` is NEVER inherited.
 * - Dark Mode activates ONLY when `'dark'` was explicitly selected by the user.
 * - Legacy `'system'`, null, empty, or unrecognized values resolve strictly to `'light'`.
 */
export function resolveExplicitTheme(raw: unknown): ExplicitTheme {
  return raw === 'dark' ? 'dark' : 'light';
}

/**
 * Returns true only when a persisted value represents an explicit user choice
 * (`'light'` or `'dark'`), excluding legacy `'system'` or missing values.
 */
export function isExplicitThemeValue(raw: unknown): raw is ExplicitTheme {
  return raw === 'light' || raw === 'dark';
}

/**
 * Inline pre-hydration script injected in `<head>` to prevent FOUC and hydration
 * mismatches. Deliberately NEVER queries `window.matchMedia('(prefers-color-scheme: dark)')`.
 */
export const THEME_INIT_SCRIPT = `
(function() {
  try {
    if (typeof location !== 'undefined' && location.pathname) {
      var seg = (location.pathname.split('/')[1] || '');
      if (seg === 'en' || seg === 'pt-BR' || seg === 'es' || seg === 'fr' || seg === 'de') {
        document.documentElement.lang = seg;
      }
    }
    var stored = localStorage.getItem('${THEME_STORAGE_KEY}');
    if (stored === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
      if (stored === 'system') {
        localStorage.setItem('${THEME_STORAGE_KEY}', 'light');
      }
    }
    var acc = localStorage.getItem('${ACCENT_STORAGE_KEY}');
    if (acc === 'violet' || acc === 'cyan' || acc === 'emerald' || acc === 'indigo') {
      document.documentElement.setAttribute('data-accent', acc);
    }
  } catch (e) {}
})();
`;
