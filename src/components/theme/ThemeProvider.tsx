'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { usePathname } from 'next/navigation';
import {
  fetchClientSession,
  invalidateClientSessionCache,
} from '@/lib/auth/client-session';
import {
  ACCENT_STORAGE_KEY,
  resolveExplicitTheme,
  resolveSyncedThemeForAccountTransition,
  THEME_COOKIE_NAME,
  THEME_OWNER_STORAGE_KEY,
  THEME_STORAGE_KEY,
  type AccentPreset,
  type ExplicitTheme,
  type LegacyThemeInput,
} from '@/lib/theme/resolve';

export type ThemePreference = ExplicitTheme;
export type { AccentPreset };

interface ThemeContextValue {
  theme: ThemePreference;
  resolvedTheme: ExplicitTheme;
  accent: AccentPreset;
  setTheme: (theme: LegacyThemeInput, options?: { persistRemote?: boolean }) => void;
  toggleTheme: () => void;
  setAccent: (accent: AccentPreset) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function applyThemeClass(resolved: ExplicitTheme) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (resolved === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
}

function applyAccentAttr(accent: AccentPreset) {
  if (typeof document === 'undefined') return;
  document.documentElement.setAttribute('data-accent', accent);
}

function writeThemeCookie(theme: ExplicitTheme) {
  if (typeof document === 'undefined') return;
  try {
    document.cookie = `${THEME_COOKIE_NAME}=${theme}; path=/; max-age=31536000; SameSite=Lax`;
  } catch {
    // Ignore cookie errors in restricted contexts
  }
}

function writeLocalTheme(theme: ExplicitTheme) {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Ignore storage errors in private browsing
  }
  writeThemeCookie(theme);
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  // Always initialize identically on SSR and first client render to prevent hydration mismatch.
  // The blocking inline head script applies `.dark` synchronously BEFORE first paint when explicitly selected.
  const [theme, setThemeState] = useState<ThemePreference>('light');
  const [resolvedTheme, setResolvedTheme] = useState<ExplicitTheme>('light');
  const [accent, setAccentState] = useState<AccentPreset>('violet');
  const authenticatedUserIdRef = useRef<string | null>(null);
  const lastSyncedUserIdRef = useRef<string | null>(null);
  const pathname = usePathname();

  const applyExplicitLocal = useCallback((next: ExplicitTheme, writeStorage: boolean) => {
    setThemeState(next);
    setResolvedTheme(next);
    applyThemeClass(next);
    if (writeStorage) {
      writeLocalTheme(next);
    }
  }, []);

  // 1. Hydrate local theme & accent (strictly explicit Light Mode default, no OS color-scheme inheritance)
  useEffect(() => {
    try {
      const rawStored = window.localStorage.getItem(THEME_STORAGE_KEY);
      const initial = resolveExplicitTheme(rawStored);
      // Normalize legacy 'system' value to explicit 'light'
      applyExplicitLocal(initial, rawStored === 'system');

      const storedAccent = window.localStorage.getItem(ACCENT_STORAGE_KEY) as AccentPreset | null;
      if (
        storedAccent === 'violet' ||
        storedAccent === 'cyan' ||
        storedAccent === 'emerald' ||
        storedAccent === 'indigo'
      ) {
        setAccentState(storedAccent);
        applyAccentAttr(storedAccent);
      }
    } catch {
      applyExplicitLocal('light', false);
    }

    // Keep open tabs synchronized when the user changes theme manually in another tab
    const handleStorage = (event: StorageEvent) => {
      if (event.key === THEME_STORAGE_KEY) {
        const next = resolveExplicitTheme(event.newValue);
        applyExplicitLocal(next, false);
      } else if (
        event.key === ACCENT_STORAGE_KEY &&
        (event.newValue === 'violet' ||
          event.newValue === 'cyan' ||
          event.newValue === 'emerald' ||
          event.newValue === 'indigo')
      ) {
        setAccentState(event.newValue);
        applyAccentAttr(event.newValue);
      }
    };

    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [applyExplicitLocal]);

  // 2. Synchronize authenticated user preferences from PostgreSQL (cross-device & post-login)
  useEffect(() => {
    let cancelled = false;
    const syncAuthenticatedTheme = async () => {
      try {
        const data = await fetchClientSession();
        if (!data || cancelled) return;

        if (!data.authenticated || !data.user?.id) {
          // If an authenticated user just logged out, reset local theme to Light Mode so a different subsequent user never inherits the previous user's Dark Mode
          if (authenticatedUserIdRef.current !== null) {
            try {
              window.localStorage.removeItem(THEME_OWNER_STORAGE_KEY);
            } catch {
              // ignore
            }
            applyExplicitLocal('light', true);
          }
          authenticatedUserIdRef.current = null;
          lastSyncedUserIdRef.current = null;
          return;
        }

        const userId = data.user.id;
        authenticatedUserIdRef.current = userId;

        // Only apply remote preference once per authenticated session transition so manual toggles aren't overwritten
        if (lastSyncedUserIdRef.current !== userId) {
          lastSyncedUserIdRef.current = userId;
          let rawLocal: string | null = null;
          let localOwner: string | null = null;
          try {
            rawLocal = window.localStorage.getItem(THEME_STORAGE_KEY);
            localOwner = window.localStorage.getItem(THEME_OWNER_STORAGE_KEY);
          } catch {
            rawLocal = null;
            localOwner = null;
          }

          const nextTheme = resolveSyncedThemeForAccountTransition({
            userId,
            remoteThemePreference: data.user.themePreference,
            hasExplicitRemotePreference: Boolean(data.user.hasExplicitThemePreference),
            localStoredTheme: rawLocal,
            localThemeOwnerId: localOwner,
          });
          applyExplicitLocal(nextTheme, true);
          try {
            window.localStorage.setItem(THEME_OWNER_STORAGE_KEY, userId);
          } catch {
            // ignore
          }

          if (
            data.user.accentPreset === 'violet' ||
            data.user.accentPreset === 'cyan' ||
            data.user.accentPreset === 'emerald' ||
            data.user.accentPreset === 'indigo'
          ) {
            setAccentState(data.user.accentPreset);
            applyAccentAttr(data.user.accentPreset);
            try {
              window.localStorage.setItem(ACCENT_STORAGE_KEY, data.user.accentPreset);
            } catch {
              // ignore
            }
          }
        }
      } catch {
        // Keep current local theme silently when offline or unauthenticated
      }
    };

    void syncAuthenticatedTheme();
    return () => {
      cancelled = true;
    };
  }, [pathname, applyExplicitLocal]);

  const setTheme = useCallback(
    (next: LegacyThemeInput, options?: { persistRemote?: boolean }) => {
      const explicit = resolveExplicitTheme(next);
      applyExplicitLocal(explicit, true);
      if (authenticatedUserIdRef.current) {
        try {
          window.localStorage.setItem(THEME_OWNER_STORAGE_KEY, authenticatedUserIdRef.current);
        } catch {
          // ignore
        }
      }

      const shouldPersistRemote = options?.persistRemote !== false;
      if (shouldPersistRemote && authenticatedUserIdRef.current) {
        void fetch('/api/auth/profile', {
          method: 'PATCH',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ themePreference: explicit }),
        })
          .then(() => {
            invalidateClientSessionCache();
          })
          .catch(() => undefined);
      }
    },
    [applyExplicitLocal]
  );

  const toggleTheme = useCallback(() => {
    const next: ExplicitTheme = resolvedTheme === 'dark' ? 'light' : 'dark';
    setTheme(next, { persistRemote: true });
  }, [resolvedTheme, setTheme]);

  const setAccent = useCallback((next: AccentPreset) => {
    setAccentState(next);
    try {
      window.localStorage.setItem(ACCENT_STORAGE_KEY, next);
    } catch {
      // ignore
    }
    applyAccentAttr(next);
    if (authenticatedUserIdRef.current) {
      void fetch('/api/auth/profile', {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accentPreset: next }),
      }).catch(() => undefined);
    }
  }, []);

  return (
    <ThemeContext.Provider
      value={{ theme, resolvedTheme, accent, setTheme, toggleTheme, setAccent }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return ctx;
}
