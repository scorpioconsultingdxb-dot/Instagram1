import type { Prisma, PrismaClient } from '@prisma/client';
import { getPrismaClient } from '@/lib/db/prisma';
import { isDatabaseConfigured } from '@/lib/env';
import { redactSecretsAndPii } from '@/lib/integrations/credentials';

export const APIFY_CONNECTION_SETTING_KEY = 'apify_connection_verification_v1';

/**
 * Strictly sanitized, non-secret Apify read-only connection verification record
 * persisted in PostgreSQL `public.system_settings`.
 * NEVER stores `APIFY_API_TOKEN`, `APIFY_WEBHOOK_SECRET`, or any raw credentials.
 */
export interface PersistedApifyConnectionRecord {
  status: 'unverified' | 'verified' | 'failed';
  lastVerifiedAt: string | null;
  lastSuccessfulVerificationAt: string | null;
  lastFailedVerificationAt: string | null;
  verificationLatencyMs: number | null;
  readOnlyVerificationCount: number;
  tokenValid: boolean;
  planId: string | null;
  monthlyUsageUsd: number | null;
  maxMonthlyUsageUsd: number | null;
  remainingAllowanceUsd: number | null;
  maxConcurrentRuns: number | null;
  dataRetentionDays: number | null;
  approvedActorId: 'apify/instagram-profile-scraper';
  approvedActorAccessible: boolean;
  actorRunsStarted: 0;
  note: string;
  storageBackend: 'postgresql' | 'process_local';
}

export function createDefaultPersistedApifyConnection(
  storageBackend: 'postgresql' | 'process_local' = isDatabaseConfigured() ? 'postgresql' : 'process_local'
): PersistedApifyConnectionRecord {
  return {
    status: 'unverified',
    lastVerifiedAt: null,
    lastSuccessfulVerificationAt: null,
    lastFailedVerificationAt: null,
    verificationLatencyMs: null,
    readOnlyVerificationCount: 0,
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
    note: 'Read-only server-side verification has not been executed yet.',
    storageBackend,
  };
}

function sanitizeRecord(raw: Partial<PersistedApifyConnectionRecord>, backend: 'postgresql' | 'process_local'): PersistedApifyConnectionRecord {
  const base = createDefaultPersistedApifyConnection(backend);
  return {
    ...base,
    status: raw.status === 'verified' || raw.status === 'failed' ? raw.status : 'unverified',
    lastVerifiedAt: typeof raw.lastVerifiedAt === 'string' ? raw.lastVerifiedAt : null,
    lastSuccessfulVerificationAt:
      typeof raw.lastSuccessfulVerificationAt === 'string' ? raw.lastSuccessfulVerificationAt : null,
    lastFailedVerificationAt:
      typeof raw.lastFailedVerificationAt === 'string' ? raw.lastFailedVerificationAt : null,
    verificationLatencyMs:
      typeof raw.verificationLatencyMs === 'number' && Number.isFinite(raw.verificationLatencyMs)
        ? Math.max(0, Math.round(raw.verificationLatencyMs))
        : null,
    readOnlyVerificationCount:
      typeof raw.readOnlyVerificationCount === 'number' && Number.isFinite(raw.readOnlyVerificationCount)
        ? Math.max(0, Math.round(raw.readOnlyVerificationCount))
        : 0,
    tokenValid: Boolean(raw.tokenValid),
    planId: typeof raw.planId === 'string' ? raw.planId.slice(0, 64) : null,
    monthlyUsageUsd:
      typeof raw.monthlyUsageUsd === 'number' && Number.isFinite(raw.monthlyUsageUsd)
        ? Number(raw.monthlyUsageUsd.toFixed(4))
        : null,
    maxMonthlyUsageUsd:
      typeof raw.maxMonthlyUsageUsd === 'number' && Number.isFinite(raw.maxMonthlyUsageUsd)
        ? Number(raw.maxMonthlyUsageUsd.toFixed(4))
        : null,
    remainingAllowanceUsd:
      typeof raw.remainingAllowanceUsd === 'number' && Number.isFinite(raw.remainingAllowanceUsd)
        ? Number(raw.remainingAllowanceUsd.toFixed(4))
        : null,
    maxConcurrentRuns:
      typeof raw.maxConcurrentRuns === 'number' && Number.isFinite(raw.maxConcurrentRuns)
        ? Math.max(0, Math.round(raw.maxConcurrentRuns))
        : null,
    dataRetentionDays:
      typeof raw.dataRetentionDays === 'number' && Number.isFinite(raw.dataRetentionDays)
        ? Math.max(0, Math.round(raw.dataRetentionDays))
        : null,
    approvedActorId: 'apify/instagram-profile-scraper',
    approvedActorAccessible: Boolean(raw.approvedActorAccessible),
    actorRunsStarted: 0,
    note: redactSecretsAndPii(typeof raw.note === 'string' ? raw.note : base.note),
    storageBackend: backend,
  };
}

/**
 * Loads the persisted Apify connection verification state from PostgreSQL
 * `public.system_settings` so verification status survives serverless cold starts.
 */
export async function loadPersistedApifyConnection(
  client?: PrismaClient
): Promise<PersistedApifyConnectionRecord | null> {
  if (!isDatabaseConfigured() && !client) {
    return null;
  }
  try {
    const db = client ?? getPrismaClient();
    const row = await db.systemSetting.findUnique({
      where: { key: APIFY_CONNECTION_SETTING_KEY },
    });
    if (!row?.value || typeof row.value !== 'object') {
      return null;
    }
    return sanitizeRecord(row.value as Partial<PersistedApifyConnectionRecord>, 'postgresql');
  } catch {
    return null;
  }
}

/**
 * Persists a strictly sanitized, non-secret Apify read-only connection verification
 * record into PostgreSQL `public.system_settings`.
 */
export async function savePersistedApifyConnection(
  record: PersistedApifyConnectionRecord,
  client?: PrismaClient
): Promise<PersistedApifyConnectionRecord> {
  const sanitized = sanitizeRecord(
    record,
    isDatabaseConfigured() || client ? 'postgresql' : 'process_local'
  );
  if (!isDatabaseConfigured() && !client) {
    return sanitized;
  }
  try {
    const db = client ?? getPrismaClient();
    await db.systemSetting.upsert({
      where: { key: APIFY_CONNECTION_SETTING_KEY },
      update: { value: sanitized as unknown as Prisma.InputJsonValue },
      create: {
        key: APIFY_CONNECTION_SETTING_KEY,
        value: sanitized as unknown as Prisma.InputJsonValue,
      },
    });
    return sanitized;
  } catch {
    return { ...sanitized, storageBackend: 'process_local' };
  }
}
