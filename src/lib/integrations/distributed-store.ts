import { randomUUID } from 'node:crypto';
import type { Prisma, PrismaClient } from '@prisma/client';
import { getPrismaClient } from '@/lib/db/prisma';
import { getEnv, isDatabaseConfigured } from '@/lib/env';
import { redactSecretsAndPii } from './credentials';
import type { IntegrationProviderId } from './types';

export type CoordinationBackend = 'postgresql' | 'process_local';

export interface DistributedSpendReservation {
  allowed: boolean;
  backend: CoordinationBackend;
  reason?: string;
  reservationId?: string;
  deduplicated?: boolean;
  expiredRecoveredCount?: number;
  dailySpentUsd: number;
  dailyCapUsd: number;
  monthlySpentUsd: number;
  monthlyCapUsd: number;
  providerDailySpentUsd?: number;
  providerDailyCapUsd?: number;
  providerMonthlySpentUsd?: number;
  providerMonthlyCapUsd?: number;
}

export interface PersistentEmergencyStates {
  backend: CoordinationBackend;
  globalKillSwitchActive: boolean;
  providerKillSwitches: Record<string, boolean>;
  dailySpentUsd: number;
  monthlySpentUsd: number;
  dailyCapUsd: number;
  monthlyCapUsd: number;
  persistedApiCalls24h: number;
  persistedApiErrors24h: number;
  recentPersistedErrors: Array<{
    id: string;
    providerId: string;
    endpoint: string;
    statusCode: number;
    latencyMs: number | null;
    createdAt: string;
  }>;
  redisAdapterConfigured: false | true;
}

const GLOBAL_BUDGET_SCOPE = 'global_api';

function providerBudgetScope(providerId: IntegrationProviderId): string {
  return `provider:${providerId}`;
}

function startOfUtcDay(now: Date = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0));
}

function startOfUtcMonth(now: Date = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0));
}

/**
 * Optional Redis Coordinator Adapter interface (Phase 5 horizontal scaling).
 * Remains strictly INACTIVE unless UPSTASH_REDIS_REST_URL & UPSTASH_REDIS_REST_TOKEN
 * are explicitly configured and approved by the owner.
 */
export interface OptionalRedisCoordinator {
  readonly configured: boolean;
  readonly providerLabel: string;
}

export function getOptionalRedisAdapterStatus(): OptionalRedisCoordinator {
  const env = getEnv();
  const configured = Boolean(env.UPSTASH_REDIS_REST_URL && env.UPSTASH_REDIS_REST_TOKEN);
  return {
    configured,
    providerLabel: configured
      ? 'Upstash Redis REST (Configured — Standby)'
      : 'Redis Optional Adapter (Not Configured — Using PostgreSQL Coordination)',
  };
}

function getProviderDefaultBudgetCaps(providerId: IntegrationProviderId): {
  dailyCapUsd: number;
  monthlyCapUsd: number;
} {
  const env = getEnv();
  if (providerId === 'apify_public_instagram') {
    return {
      dailyCapUsd: env.APIFY_DAILY_BUDGET_USD,
      monthlyCapUsd: env.APIFY_MONTHLY_BUDGET_USD,
    };
  }
  if (providerId === 'gemini_ai') {
    return {
      dailyCapUsd: env.AI_DAILY_BUDGET_USD,
      monthlyCapUsd: env.AI_MONTHLY_BUDGET_USD,
    };
  }
  return {
    dailyCapUsd: env.API_DAILY_COST_CAP_USD,
    monthlyCapUsd: env.API_MONTHLY_COST_CAP_USD,
  };
}

function minPositiveCaps(values: Array<number | null | undefined>): number {
  const finite = values.filter(
    (v): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0
  );
  if (finite.length === 0) return 0;
  return Number(Math.min(...finite).toFixed(4));
}

async function recoverExpiredReservationsInTx(
  tx: Prisma.TransactionClient,
  now: Date,
  dayStart: Date,
  monthStart: Date
): Promise<{ recoveredCount: number; recoveredUsd: number }> {
  const rows = await tx.operationalMetric.findMany({
    where: {
      metricName: 'api_spend_usd',
      recordedAt: { gte: monthStart },
    },
    select: {
      id: true,
      value: true,
      labels: true,
      recordedAt: true,
    },
  });

  const reconciledIds = new Set<string>();
  const pendingExpired: Array<{
    reservationId: string;
    providerId: string;
    amountUsd: number;
    recordedAt: Date;
  }> = [];

  for (const row of rows) {
    const labels = (row.labels ?? {}) as Record<string, unknown>;
    const resId = typeof labels.reservationId === 'string' ? labels.reservationId : null;
    if (!resId) continue;

    if (typeof labels.reconciliation === 'string') {
      reconciledIds.add(resId);
    } else if (
      labels.status === 'reserved' &&
      typeof labels.expiresAt === 'string' &&
      Date.parse(labels.expiresAt) <= now.getTime()
    ) {
      pendingExpired.push({
        reservationId: resId,
        providerId: typeof labels.providerId === 'string' ? labels.providerId : 'unknown',
        amountUsd: Math.abs(Number(row.value)),
        recordedAt: row.recordedAt,
      });
    }
  }

  let recoveredCount = 0;
  let recoveredUsd = 0;
  for (const exp of pendingExpired) {
    if (reconciledIds.has(exp.reservationId)) continue;
    reconciledIds.add(exp.reservationId);
    const refundAmount = Number((-exp.amountUsd).toFixed(4));
    await tx.operationalMetric.create({
      data: {
        metricName: 'api_spend_usd',
        value: refundAmount,
        unit: 'usd',
        labels: {
          providerId: exp.providerId,
          reservationId: exp.reservationId,
          reconciliation: 'expired_recovered',
          recoveredAt: now.toISOString(),
        } as unknown as Prisma.InputJsonValue,
        recordedAt: exp.recordedAt >= dayStart ? now : exp.recordedAt,
      },
    });
    recoveredCount += 1;
    recoveredUsd = Number((recoveredUsd + exp.amountUsd).toFixed(6));
  }

  return { recoveredCount, recoveredUsd };
}

/**
 * Reclaims any expired, un-reconciled PostgreSQL spend reservations left behind by
 * crashed serverless instances so temporary reservations never permanently leak budget.
 */
export async function recoverExpiredDistributedReservations(
  client?: PrismaClient,
  now: Date = new Date()
): Promise<{ recoveredCount: number; recoveredUsd: number }> {
  if (!isDatabaseConfigured() && !client) {
    return { recoveredCount: 0, recoveredUsd: 0 };
  }
  const db = client ?? getPrismaClient();
  const dayStart = startOfUtcDay(now);
  const monthStart = startOfUtcMonth(now);
  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('viewora:distributed_api_budget'))`;
    return recoverExpiredReservationsInTx(tx, now, dayStart, monthStart);
  });
}

/**
 * Atomic, PostgreSQL-backed API spend reservation & kill-switch verification.
 * Uses `pg_advisory_xact_lock` to serialize concurrent multi-instance cost reservations
 * across Vercel serverless instances against `cost_budgets` and `operational_metrics`
 * (`metric_name = 'api_spend_usd'`), enforcing:
 *   - Global & provider emergency kill switches
 *   - Automatic expired reservation recovery
 *   - Idempotency deduplication by `idempotencyKey`
 *   - Strict lowest-applicable caps across Global, Provider, DB overrides & Platform Allowance
 */
export async function reserveDistributedApiBudget(params: {
  providerId: IntegrationProviderId;
  estimatedCostUsd: number;
  idempotencyKey?: string;
  providerDailyCapUsd?: number;
  providerMonthlyCapUsd?: number;
  remainingPlatformAllowanceUsd?: number | null;
  reservationTtlMs?: number;
  client?: PrismaClient;
}): Promise<DistributedSpendReservation> {
  const env = getEnv();
  const dailyCapDefault = env.API_DAILY_COST_CAP_USD;
  const monthlyCapDefault = env.API_MONTHLY_COST_CAP_USD;
  const providerEnvCaps = getProviderDefaultBudgetCaps(params.providerId);

  if (!isDatabaseConfigured() && !params.client) {
    return {
      allowed: true,
      backend: 'process_local',
      dailySpentUsd: 0,
      dailyCapUsd: dailyCapDefault,
      monthlySpentUsd: 0,
      monthlyCapUsd: monthlyCapDefault,
      providerDailySpentUsd: 0,
      providerDailyCapUsd: minPositiveCaps([
        dailyCapDefault,
        providerEnvCaps.dailyCapUsd,
        params.providerDailyCapUsd,
        params.remainingPlatformAllowanceUsd,
      ]),
      providerMonthlySpentUsd: 0,
      providerMonthlyCapUsd: minPositiveCaps([
        monthlyCapDefault,
        providerEnvCaps.monthlyCapUsd,
        params.providerMonthlyCapUsd,
        params.remainingPlatformAllowanceUsd,
      ]),
    };
  }

  const db = params.client ?? getPrismaClient();
  const now = new Date();
  const dayStart = startOfUtcDay(now);
  const monthStart = startOfUtcMonth(now);
  const ttlMs = Math.max(50, Math.min(params.reservationTtlMs ?? 120_000, 600_000));

  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('viewora:distributed_api_budget'))`;

    const [globalBudget, providerBudget] = await Promise.all([
      tx.costBudget.findUnique({ where: { scope: GLOBAL_BUDGET_SCOPE } }),
      tx.costBudget.findUnique({ where: { scope: providerBudgetScope(params.providerId) } }),
    ]);

    // Strict lowest-applicable caps across Global, DB row, Provider env, Request override, Platform allowance
    const dailyCapUsd = minPositiveCaps([
      dailyCapDefault,
      globalBudget ? Number(globalBudget.dailyBudgetUsd) : null,
    ]);
    const monthlyCapUsd = minPositiveCaps([
      monthlyCapDefault,
      globalBudget ? Number(globalBudget.monthlyBudgetUsd) : null,
    ]);
    const providerDailyCapUsd = minPositiveCaps([
      dailyCapUsd,
      providerEnvCaps.dailyCapUsd,
      providerBudget ? Number(providerBudget.dailyBudgetUsd) : null,
      params.providerDailyCapUsd,
      params.remainingPlatformAllowanceUsd,
    ]);
    const providerMonthlyCapUsd = minPositiveCaps([
      monthlyCapUsd,
      providerEnvCaps.monthlyCapUsd,
      providerBudget ? Number(providerBudget.monthlyBudgetUsd) : null,
      params.providerMonthlyCapUsd,
      params.remainingPlatformAllowanceUsd,
    ]);

    if (globalBudget?.killSwitchActive) {
      return {
        allowed: false,
        backend: 'postgresql' as const,
        reason: 'Global API emergency kill switch is active in PostgreSQL.',
        dailySpentUsd: 0,
        dailyCapUsd,
        monthlySpentUsd: 0,
        monthlyCapUsd,
        providerDailySpentUsd: 0,
        providerDailyCapUsd,
        providerMonthlySpentUsd: 0,
        providerMonthlyCapUsd,
      };
    }

    if (providerBudget?.killSwitchActive) {
      return {
        allowed: false,
        backend: 'postgresql' as const,
        reason: `Provider "${params.providerId}" emergency kill switch is active in PostgreSQL.`,
        dailySpentUsd: 0,
        dailyCapUsd,
        monthlySpentUsd: 0,
        monthlyCapUsd,
        providerDailySpentUsd: 0,
        providerDailyCapUsd,
        providerMonthlySpentUsd: 0,
        providerMonthlyCapUsd,
      };
    }

    // Automatically reclaim expired reservations left by crashed instances
    const { recoveredCount: expiredRecoveredCount } = await recoverExpiredReservationsInTx(
      tx,
      now,
      dayStart,
      monthStart
    );

    // Load monthly spend rows once inside the advisory lock to compute exact global & provider sums + idempotency
    const monthRows = await tx.operationalMetric.findMany({
      where: { metricName: 'api_spend_usd', recordedAt: { gte: monthStart } },
      select: { value: true, labels: true, recordedAt: true },
    });

    let dailySpentRaw = 0;
    let monthlySpentRaw = 0;
    let providerDailySpentRaw = 0;
    let providerMonthlySpentRaw = 0;

    const cancelledOrExpiredResIds = new Set<string>();
    const activeIdempotencyMap = new Map<string, string>();

    for (const row of monthRows) {
      const val = Number(row.value);
      const labels = (row.labels ?? {}) as Record<string, unknown>;
      const rowProvider = typeof labels.providerId === 'string' ? labels.providerId : null;
      const resId = typeof labels.reservationId === 'string' ? labels.reservationId : null;

      monthlySpentRaw += val;
      if (row.recordedAt >= dayStart) {
        dailySpentRaw += val;
      }
      if (rowProvider === params.providerId) {
        providerMonthlySpentRaw += val;
        if (row.recordedAt >= dayStart) {
          providerDailySpentRaw += val;
        }
      }

      if (
        resId &&
        (labels.reconciliation === 'failed_refunded' || labels.reconciliation === 'expired_recovered')
      ) {
        cancelledOrExpiredResIds.add(resId);
      }
    }

    if (params.idempotencyKey) {
      for (const row of monthRows) {
        const labels = (row.labels ?? {}) as Record<string, unknown>;
        const resId = typeof labels.reservationId === 'string' ? labels.reservationId : null;
        if (
          resId &&
          labels.status === 'reserved' &&
          labels.providerId === params.providerId &&
          labels.idempotencyKey === params.idempotencyKey &&
          !cancelledOrExpiredResIds.has(resId)
        ) {
          activeIdempotencyMap.set(params.idempotencyKey, resId);
        }
      }
    }

    const dailySpentUsd = Number(Math.max(0, dailySpentRaw).toFixed(6));
    const monthlySpentUsd = Number(Math.max(0, monthlySpentRaw).toFixed(6));
    const providerDailySpentUsd = Number(Math.max(0, providerDailySpentRaw).toFixed(6));
    const providerMonthlySpentUsd = Number(Math.max(0, providerMonthlySpentRaw).toFixed(6));

    // Idempotency deduplication: an identical active/settled request key never double-reserves budget
    if (params.idempotencyKey && activeIdempotencyMap.has(params.idempotencyKey)) {
      return {
        allowed: true,
        backend: 'postgresql' as const,
        reservationId: activeIdempotencyMap.get(params.idempotencyKey),
        deduplicated: true,
        expiredRecoveredCount,
        dailySpentUsd,
        dailyCapUsd,
        monthlySpentUsd,
        monthlyCapUsd,
        providerDailySpentUsd,
        providerDailyCapUsd,
        providerMonthlySpentUsd,
        providerMonthlyCapUsd,
      };
    }

    const requestedCost = Number(Math.max(0, params.estimatedCostUsd).toFixed(4));
    let createdReservationId: string | undefined;

    if (requestedCost > 0) {
      if (dailySpentUsd + requestedCost > dailyCapUsd + 1e-9) {
        return {
          allowed: false,
          backend: 'postgresql' as const,
          reason: `PostgreSQL atomic global daily API budget cap reached ($${dailySpentUsd.toFixed(4)} / $${dailyCapUsd.toFixed(2)}).`,
          expiredRecoveredCount,
          dailySpentUsd,
          dailyCapUsd,
          monthlySpentUsd,
          monthlyCapUsd,
          providerDailySpentUsd,
          providerDailyCapUsd,
          providerMonthlySpentUsd,
          providerMonthlyCapUsd,
        };
      }
      if (monthlySpentUsd + requestedCost > monthlyCapUsd + 1e-9) {
        return {
          allowed: false,
          backend: 'postgresql' as const,
          reason: `PostgreSQL atomic global monthly API budget cap reached ($${monthlySpentUsd.toFixed(4)} / $${monthlyCapUsd.toFixed(2)}).`,
          expiredRecoveredCount,
          dailySpentUsd,
          dailyCapUsd,
          monthlySpentUsd,
          monthlyCapUsd,
          providerDailySpentUsd,
          providerDailyCapUsd,
          providerMonthlySpentUsd,
          providerMonthlyCapUsd,
        };
      }
      if (providerDailySpentUsd + requestedCost > providerDailyCapUsd + 1e-9) {
        return {
          allowed: false,
          backend: 'postgresql' as const,
          reason: `PostgreSQL atomic provider "${params.providerId}" daily budget cap reached ($${providerDailySpentUsd.toFixed(4)} / $${providerDailyCapUsd.toFixed(2)}).`,
          expiredRecoveredCount,
          dailySpentUsd,
          dailyCapUsd,
          monthlySpentUsd,
          monthlyCapUsd,
          providerDailySpentUsd,
          providerDailyCapUsd,
          providerMonthlySpentUsd,
          providerMonthlyCapUsd,
        };
      }
      if (providerMonthlySpentUsd + requestedCost > providerMonthlyCapUsd + 1e-9) {
        return {
          allowed: false,
          backend: 'postgresql' as const,
          reason: `PostgreSQL atomic provider "${params.providerId}" monthly budget cap reached ($${providerMonthlySpentUsd.toFixed(4)} / $${providerMonthlyCapUsd.toFixed(2)}).`,
          expiredRecoveredCount,
          dailySpentUsd,
          dailyCapUsd,
          monthlySpentUsd,
          monthlyCapUsd,
          providerDailySpentUsd,
          providerDailyCapUsd,
          providerMonthlySpentUsd,
          providerMonthlyCapUsd,
        };
      }

      createdReservationId = randomUUID();
      const expiresAt = new Date(now.getTime() + ttlMs).toISOString();

      await tx.operationalMetric.create({
        data: {
          metricName: 'api_spend_usd',
          value: requestedCost,
          unit: 'usd',
          labels: {
            providerId: params.providerId,
            status: 'reserved',
            reservationId: createdReservationId,
            ...(params.idempotencyKey ? { idempotencyKey: params.idempotencyKey } : {}),
            expiresAt,
          } as unknown as Prisma.InputJsonValue,
          recordedAt: now,
        },
      });
    }

    return {
      allowed: true,
      backend: 'postgresql' as const,
      reservationId: createdReservationId,
      deduplicated: false,
      expiredRecoveredCount,
      dailySpentUsd: Number((dailySpentUsd + requestedCost).toFixed(6)),
      dailyCapUsd,
      monthlySpentUsd: Number((monthlySpentUsd + requestedCost).toFixed(6)),
      monthlyCapUsd,
      providerDailySpentUsd: Number((providerDailySpentUsd + requestedCost).toFixed(6)),
      providerDailyCapUsd,
      providerMonthlySpentUsd: Number((providerMonthlySpentUsd + requestedCost).toFixed(6)),
      providerMonthlyCapUsd,
    };
  });
}

/**
 * Persists global or provider-specific emergency shutdown state in PostgreSQL `cost_budgets`,
 * taking effect across all application instances immediately.
 */
export async function setPersistentEmergencyKillSwitch(params: {
  scope: 'global' | IntegrationProviderId;
  active: boolean;
  dailyBudgetUsd?: number;
  monthlyBudgetUsd?: number;
  client?: PrismaClient;
}): Promise<{ ok: true; scopeKey: string; killSwitchActive: boolean }> {
  const env = getEnv();
  const db = params.client ?? getPrismaClient();
  const scopeKey =
    params.scope === 'global' ? GLOBAL_BUDGET_SCOPE : providerBudgetScope(params.scope);

  const row = await db.costBudget.upsert({
    where: { scope: scopeKey },
    update: {
      killSwitchActive: params.active,
      ...(params.dailyBudgetUsd !== undefined ? { dailyBudgetUsd: params.dailyBudgetUsd } : {}),
      ...(params.monthlyBudgetUsd !== undefined ? { monthlyBudgetUsd: params.monthlyBudgetUsd } : {}),
    },
    create: {
      scope: scopeKey,
      dailyBudgetUsd: params.dailyBudgetUsd ?? env.API_DAILY_COST_CAP_USD,
      monthlyBudgetUsd: params.monthlyBudgetUsd ?? env.API_MONTHLY_COST_CAP_USD,
      killSwitchActive: params.active,
    },
  });

  return { ok: true, scopeKey: row.scope, killSwitchActive: row.killSwitchActive };
}

/**
 * Records a strictly sanitized external API call log row in PostgreSQL `api_usage_logs`.
 * Never stores secrets, tokens, or personal emails.
 */
export async function recordPersistentApiUsageLog(params: {
  userId?: string | null;
  providerId: IntegrationProviderId;
  endpoint: string;
  statusCode: number;
  latencyMs: number;
  client?: PrismaClient;
}): Promise<void> {
  if (!isDatabaseConfigured() && !params.client) return;
  const db = params.client ?? getPrismaClient();
  await db.apiUsageLog.create({
    data: {
      userId: params.userId ?? null,
      providerId: params.providerId,
      endpoint: redactSecretsAndPii(params.endpoint).slice(0, 120),
      statusCode: params.statusCode,
      latencyMs: Math.max(0, Math.round(params.latencyMs)),
    },
  });
}

/**
 * Counts an authenticated user's real PostgreSQL `search_events` for the current UTC day
 * so membership daily search quotas persist across restarts and multi-instance pods.
 */
export async function countDbDailyCustomerSearches(
  userId: string,
  client: PrismaClient = getPrismaClient()
): Promise<number> {
  return client.searchEvent.count({
    where: {
      userId,
      createdAt: { gte: startOfUtcDay() },
    },
  });
}

/**
 * Loads durable PostgreSQL emergency kill-switch states, actual recorded API spend,
 * 24h call/error totals, and recent sanitized errors for the Super Admin Integration Center.
 */
export async function loadPersistentIntegrationTelemetry(
  client?: PrismaClient
): Promise<PersistentEmergencyStates> {
  const env = getEnv();
  const redis = getOptionalRedisAdapterStatus();

  if (!isDatabaseConfigured() && !client) {
    return {
      backend: 'process_local',
      globalKillSwitchActive: false,
      providerKillSwitches: {},
      dailySpentUsd: 0,
      monthlySpentUsd: 0,
      dailyCapUsd: env.API_DAILY_COST_CAP_USD,
      monthlyCapUsd: env.API_MONTHLY_COST_CAP_USD,
      persistedApiCalls24h: 0,
      persistedApiErrors24h: 0,
      recentPersistedErrors: [],
      redisAdapterConfigured: redis.configured,
    };
  }

  const db = client ?? getPrismaClient();
  const now = new Date();
  const since24h = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const dayStart = startOfUtcDay(now);
  const monthStart = startOfUtcMonth(now);

  const [budgets, daySpend, monthSpend, calls24h, errors24h, recentErrors] = await Promise.all([
    db.costBudget.findMany(),
    db.operationalMetric.aggregate({
      where: { metricName: 'api_spend_usd', recordedAt: { gte: dayStart } },
      _sum: { value: true },
    }),
    db.operationalMetric.aggregate({
      where: { metricName: 'api_spend_usd', recordedAt: { gte: monthStart } },
      _sum: { value: true },
    }),
    db.apiUsageLog.count({ where: { createdAt: { gte: since24h } } }),
    db.apiUsageLog.count({ where: { createdAt: { gte: since24h }, statusCode: { gte: 400 } } }),
    db.apiUsageLog.findMany({
      where: { statusCode: { gte: 400 } },
      orderBy: { createdAt: 'desc' },
      take: 15,
    }),
  ]);

  let globalKillSwitchActive = false;
  let dailyCapUsd = env.API_DAILY_COST_CAP_USD;
  let monthlyCapUsd = env.API_MONTHLY_COST_CAP_USD;
  const providerKillSwitches: Record<string, boolean> = {};

  for (const b of budgets) {
    if (b.scope === GLOBAL_BUDGET_SCOPE) {
      globalKillSwitchActive = b.killSwitchActive;
      dailyCapUsd = Number(b.dailyBudgetUsd);
      monthlyCapUsd = Number(b.monthlyBudgetUsd);
    } else if (b.scope.startsWith('provider:')) {
      providerKillSwitches[b.scope.slice('provider:'.length)] = b.killSwitchActive;
    }
  }

  return {
    backend: 'postgresql',
    globalKillSwitchActive,
    providerKillSwitches,
    dailySpentUsd: Number(daySpend._sum.value ?? 0),
    monthlySpentUsd: Number(monthSpend._sum.value ?? 0),
    dailyCapUsd,
    monthlyCapUsd,
    persistedApiCalls24h: calls24h,
    persistedApiErrors24h: errors24h,
    recentPersistedErrors: recentErrors.map((e) => ({
      id: e.id,
      providerId: e.providerId,
      endpoint: redactSecretsAndPii(e.endpoint),
      statusCode: e.statusCode,
      latencyMs: e.latencyMs,
      createdAt: e.createdAt.toISOString(),
    })),
    redisAdapterConfigured: redis.configured,
  };
}
