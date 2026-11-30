import type { Prisma, PrismaClient } from '@prisma/client';
import { getPrismaClient } from '@/lib/db/prisma';
import { isDatabaseConfigured } from '@/lib/env';
import { redactSecretsAndPii } from '@/lib/integrations/credentials';

export const GEMINI_CONNECTION_SETTING_KEY = 'gemini_connection_verification_v1';

export interface GeminiVerificationHistoryEntry {
  checkedAt: string;
  status: 'verified' | 'failed';
  latencyMs: number;
  configuredModel: string;
  availableModelCount: number;
  note: string;
}

/**
 * Strictly sanitized, non-secret Google Gemini read-only connection verification record
 * persisted in PostgreSQL `public.system_settings`.
 * NEVER stores `GEMINI_API_KEY` or any raw credentials.
 */
export interface PersistedGeminiConnectionRecord {
  status: 'unverified' | 'verified' | 'failed';
  lastVerifiedAt: string | null;
  lastSuccessfulVerificationAt: string | null;
  lastFailedVerificationAt: string | null;
  verificationLatencyMs: number | null;
  readOnlyVerificationCount: number;
  apiKeyValid: boolean;
  configuredModel: string;
  modelDisplayName: string | null;
  modelVersion: string | null;
  modelAccessible: boolean;
  inputTokenLimit: number | null;
  outputTokenLimit: number | null;
  supportedGenerationMethods: string[];
  availableModels: string[];
  verificationHistory: GeminiVerificationHistoryEntry[];
  contentGenerationsStarted: 0;
  note: string;
  storageBackend: 'postgresql' | 'process_local';
}

export function createDefaultPersistedGeminiConnection(
  configuredModel = 'gemini-3.5-flash-lite',
  storageBackend: 'postgresql' | 'process_local' = isDatabaseConfigured()
    ? 'postgresql'
    : 'process_local'
): PersistedGeminiConnectionRecord {
  return {
    status: 'unverified',
    lastVerifiedAt: null,
    lastSuccessfulVerificationAt: null,
    lastFailedVerificationAt: null,
    verificationLatencyMs: null,
    readOnlyVerificationCount: 0,
    apiKeyValid: false,
    configuredModel,
    modelDisplayName: null,
    modelVersion: null,
    modelAccessible: false,
    inputTokenLimit: null,
    outputTokenLimit: null,
    supportedGenerationMethods: [],
    availableModels: [],
    verificationHistory: [],
    contentGenerationsStarted: 0,
    note: 'Read-only Gemini model metadata verification ($0, zero AI generation) has not been executed yet.',
    storageBackend,
  };
}

function sanitizeHistory(raw: unknown): GeminiVerificationHistoryEntry[] {
  if (!Array.isArray(raw)) return [];
  const entries: GeminiVerificationHistoryEntry[] = [];
  for (const item of raw.slice(0, 10)) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    if (typeof obj.checkedAt !== 'string') continue;
    entries.push({
      checkedAt: obj.checkedAt.slice(0, 40),
      status: obj.status === 'verified' ? 'verified' : 'failed',
      latencyMs:
        typeof obj.latencyMs === 'number' && Number.isFinite(obj.latencyMs)
          ? Math.max(0, Math.round(obj.latencyMs))
          : 0,
      configuredModel:
        typeof obj.configuredModel === 'string'
          ? obj.configuredModel.trim().slice(0, 80)
          : 'unknown',
      availableModelCount:
        typeof obj.availableModelCount === 'number' && Number.isFinite(obj.availableModelCount)
          ? Math.max(0, Math.round(obj.availableModelCount))
          : 0,
      note: redactSecretsAndPii(typeof obj.note === 'string' ? obj.note : ''),
    });
  }
  return entries;
}

function sanitizeRecord(
  raw: Partial<PersistedGeminiConnectionRecord>,
  backend: 'postgresql' | 'process_local',
  fallbackModel = 'gemini-3.5-flash-lite'
): PersistedGeminiConnectionRecord {
  const configuredModel =
    typeof raw.configuredModel === 'string' && raw.configuredModel.trim()
      ? raw.configuredModel.trim().slice(0, 80)
      : fallbackModel;
  const base = createDefaultPersistedGeminiConnection(configuredModel, backend);
  const methods = Array.isArray(raw.supportedGenerationMethods)
    ? raw.supportedGenerationMethods
        .filter((m): m is string => typeof m === 'string' && m.trim().length > 0)
        .map((m) => m.trim().slice(0, 48))
        .slice(0, 12)
    : [];
  const availableModels = Array.isArray(raw.availableModels)
    ? raw.availableModels
        .filter((m): m is string => typeof m === 'string' && m.trim().length > 0)
        .map((m) => m.trim().replace(/^models\//i, '').slice(0, 80))
        .slice(0, 24)
    : [];

  return {
    ...base,
    status: raw.status === 'verified' || raw.status === 'failed' ? raw.status : 'unverified',
    lastVerifiedAt: typeof raw.lastVerifiedAt === 'string' ? raw.lastVerifiedAt : null,
    lastSuccessfulVerificationAt:
      typeof raw.lastSuccessfulVerificationAt === 'string'
        ? raw.lastSuccessfulVerificationAt
        : null,
    lastFailedVerificationAt:
      typeof raw.lastFailedVerificationAt === 'string' ? raw.lastFailedVerificationAt : null,
    verificationLatencyMs:
      typeof raw.verificationLatencyMs === 'number' && Number.isFinite(raw.verificationLatencyMs)
        ? Math.max(0, Math.round(raw.verificationLatencyMs))
        : null,
    readOnlyVerificationCount:
      typeof raw.readOnlyVerificationCount === 'number' &&
      Number.isFinite(raw.readOnlyVerificationCount)
        ? Math.max(0, Math.round(raw.readOnlyVerificationCount))
        : 0,
    apiKeyValid: Boolean(raw.apiKeyValid),
    configuredModel,
    modelDisplayName:
      typeof raw.modelDisplayName === 'string' ? raw.modelDisplayName.slice(0, 120) : null,
    modelVersion: typeof raw.modelVersion === 'string' ? raw.modelVersion.slice(0, 64) : null,
    modelAccessible: Boolean(raw.modelAccessible),
    inputTokenLimit:
      typeof raw.inputTokenLimit === 'number' && Number.isFinite(raw.inputTokenLimit)
        ? Math.max(0, Math.round(raw.inputTokenLimit))
        : null,
    outputTokenLimit:
      typeof raw.outputTokenLimit === 'number' && Number.isFinite(raw.outputTokenLimit)
        ? Math.max(0, Math.round(raw.outputTokenLimit))
        : null,
    supportedGenerationMethods: methods,
    availableModels,
    verificationHistory: sanitizeHistory(raw.verificationHistory),
    contentGenerationsStarted: 0,
    note: redactSecretsAndPii(typeof raw.note === 'string' ? raw.note : base.note),
    storageBackend: backend,
  };
}

/**
 * Loads the persisted Gemini connection verification state from PostgreSQL
 * `public.system_settings` so verification status and history survive serverless cold starts.
 */
export async function loadPersistedGeminiConnection(
  configuredModel?: string,
  client?: PrismaClient
): Promise<PersistedGeminiConnectionRecord | null> {
  if (!isDatabaseConfigured() && !client) {
    return null;
  }
  try {
    const db = client ?? getPrismaClient();
    const row = await db.systemSetting.findUnique({
      where: { key: GEMINI_CONNECTION_SETTING_KEY },
    });
    if (!row || !row.value || typeof row.value !== 'object') {
      return null;
    }
    return sanitizeRecord(
      row.value as Partial<PersistedGeminiConnectionRecord>,
      'postgresql',
      configuredModel
    );
  } catch {
    return null;
  }
}

/**
 * Persists a sanitized, non-secret Gemini read-only connection verification record
 * in PostgreSQL `public.system_settings`. Never stores raw API keys.
 */
export async function savePersistedGeminiConnection(
  record: PersistedGeminiConnectionRecord,
  client?: PrismaClient
): Promise<PersistedGeminiConnectionRecord> {
  if (!isDatabaseConfigured() && !client) {
    return sanitizeRecord(record, 'process_local', record.configuredModel);
  }
  const sanitized = sanitizeRecord(record, 'postgresql', record.configuredModel);
  try {
    const db = client ?? getPrismaClient();
    await db.systemSetting.upsert({
      where: { key: GEMINI_CONNECTION_SETTING_KEY },
      update: {
        value: sanitized as unknown as Prisma.InputJsonValue,
      },
      create: {
        key: GEMINI_CONNECTION_SETTING_KEY,
        value: sanitized as unknown as Prisma.InputJsonValue,
      },
    });
    return sanitized;
  } catch {
    return sanitizeRecord(record, 'process_local', record.configuredModel);
  }
}
