'use client';

import type { PlanCode } from '@/lib/entitlements/types';

export interface ClientSessionUser {
  id: string;
  email: string;
  fullName: string;
  planCode: PlanCode;
  role: string;
  segment: string;
  isAdmin: boolean;
  themePreference?: 'light' | 'dark';
  hasExplicitThemePreference?: boolean;
  accentPreset?: string;
}

export interface ClientSessionResponse {
  authenticated: boolean;
  user: ClientSessionUser | null;
}

const SESSION_CACHE_TTL_MS = 5000;
let inflightRequest: Promise<ClientSessionResponse | null> | null = null;
let cachedSession: { data: ClientSessionResponse; expiresAt: number } | null = null;

/**
 * Deduplicates concurrent client-side `/api/auth/session` probes across
 * `ThemeProvider`, `SiteHeader`, and interactive widgets so navigation triggers
 * at most ONE session request instead of redundant duplicate calls.
 * Never caches private data in shared/public caches — strictly in-memory per browser tab.
 */
export async function fetchClientSession(options?: {
  forceRefresh?: boolean;
}): Promise<ClientSessionResponse | null> {
  if (!options?.forceRefresh && cachedSession && Date.now() < cachedSession.expiresAt) {
    return cachedSession.data;
  }
  if (!options?.forceRefresh && inflightRequest) {
    return inflightRequest;
  }

  inflightRequest = fetch('/api/auth/session', {
    method: 'GET',
    credentials: 'same-origin',
    cache: 'no-store',
  })
    .then(async (res) => {
      if (!res.ok) return null;
      const data = (await res.json()) as ClientSessionResponse;
      cachedSession = {
        data,
        expiresAt: Date.now() + SESSION_CACHE_TTL_MS,
      };
      return data;
    })
    .catch(() => null)
    .finally(() => {
      inflightRequest = null;
    });

  return inflightRequest;
}

export function invalidateClientSessionCache(): void {
  cachedSession = null;
  inflightRequest = null;
}
