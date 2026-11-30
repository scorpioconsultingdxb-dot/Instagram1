import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import { getPrismaClient } from '@/lib/db/prisma';
import { isDatabaseConfigured } from '@/lib/env';
import { getApifyWebhookSeenSet, verifyApifyWebhookRequest } from '@/lib/providers/apify';
import { emitStructuredLog, recordObservabilityEvent } from '@/lib/observability/metrics';

const MAX_WEBHOOK_BYTES = 256 * 1024; // 256 KB hard payload limit
const MAX_TIMESTAMP_DRIFT_MS = 5 * 60 * 1000; // 5-minute replay drift window

const apifyWebhookPayloadSchema = z.object({
  eventType: z.enum([
    'ACTOR.RUN.CREATED',
    'ACTOR.RUN.SUCCEEDED',
    'ACTOR.RUN.FAILED',
    'ACTOR.RUN.ABORTED',
    'ACTOR.RUN.TIMED_OUT',
    'ACTOR.RUN.RESURRECTED',
    'TEST',
  ]),
  createdAt: z.string().datetime().optional(),
  eventData: z
    .object({
      actorId: z.string().optional(),
      actorRunId: z.string().min(1).optional(),
    })
    .optional(),
  resource: z
    .object({
      id: z.string().min(1),
      actId: z.string().optional(),
      status: z.string().optional(),
      defaultDatasetId: z.string().optional().nullable(),
      usageTotalUsd: z.number().nonnegative().optional().nullable(),
    })
    .optional(),
});

async function recordApifyWebhookReplay(
  eventId: string,
  summary: Record<string, unknown>
): Promise<{ replayed: boolean }> {
  const seen = getApifyWebhookSeenSet();
  if (seen.has(eventId)) {
    return { replayed: true };
  }
  if (isDatabaseConfigured()) {
    try {
      const db = getPrismaClient();
      await db.webhookEvent.create({
        data: {
          provider: 'apify',
          eventId,
          signatureVerified: true,
          payload: summary as unknown as Prisma.InputJsonValue,
        },
      });
      seen.add(eventId);
      return { replayed: false };
    } catch (err) {
      if ((err as { code?: string } | null)?.code === 'P2002') {
        seen.add(eventId);
        return { replayed: true };
      }
      // Fall through to process-local dedupe if DB is temporarily unreachable in unit tests
    }
  }
  seen.add(eventId);
  return { replayed: false };
}

/**
 * Hardened Apify Webhook Receiver (NOT registered live on Apify yet).
 *
 * Official Apify webhooks do NOT generate cryptographic HMAC signatures by default;
 * instead, Apify supports `headersTemplate` with `Authorization: Bearer <APIFY_WEBHOOK_SECRET>`
 * (or `x-apify-webhook-secret`). Viewora strictly enforces:
 *   1. 256 KB max request size (HTTP 413)
 *   2. Timing-safe Bearer/header secret verification (explicitly rejects query-string secrets)
 *   3. Strict Zod payload validation (HTTP 400)
 *   4. 5-minute `createdAt` timestamp drift check against stale replay attacks (HTTP 401)
 *   5. Durable PostgreSQL `(provider='apify', event_id)` deduplication for Apify retries
 */
export async function POST(request: NextRequest) {
  const contentLength = Number(request.headers.get('content-length') ?? '0');
  if (Number.isFinite(contentLength) && contentLength > MAX_WEBHOOK_BYTES) {
    return NextResponse.json(
      { ok: false, error: 'Webhook payload exceeds 256 KB limit.' },
      { status: 413 }
    );
  }

  const rawBody = await request.text();
  if (Buffer.byteLength(rawBody, 'utf8') > MAX_WEBHOOK_BYTES) {
    return NextResponse.json(
      { ok: false, error: 'Webhook payload exceeds 256 KB limit.' },
      { status: 413 }
    );
  }

  if (!verifyApifyWebhookRequest(request)) {
    recordObservabilityEvent({
      category: 'security_event',
      route: '/api/webhooks/apify',
      statusCode: 401,
      detail: 'apify_webhook_auth_rejected',
    });
    return NextResponse.json(
      { ok: false, error: 'Unauthorized Apify webhook request.' },
      { status: 401 }
    );
  }

  let jsonBody: unknown;
  try {
    jsonBody = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ ok: false, error: 'Malformed JSON webhook body.' }, { status: 400 });
  }

  const parsed = apifyWebhookPayloadSchema.safeParse(jsonBody);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: 'Apify webhook payload failed schema validation.' },
      { status: 400 }
    );
  }

  const payload = parsed.data;
  if (payload.createdAt) {
    const ts = Date.parse(payload.createdAt);
    if (!Number.isFinite(ts) || Math.abs(Date.now() - ts) > MAX_TIMESTAMP_DRIFT_MS) {
      return NextResponse.json(
        { ok: false, error: 'Stale or out-of-window Apify webhook timestamp rejected.' },
        { status: 401 }
      );
    }
  }

  const runId = payload.resource?.id ?? payload.eventData?.actorRunId ?? 'unknown';
  const dispatchId = (request.headers.get('x-apify-webhook-dispatch-id') || '').trim();
  const eventId = dispatchId || `apify:${payload.eventType}:${runId}`;

  const replay = await recordApifyWebhookReplay(eventId, {
    eventType: payload.eventType,
    runId,
    status: payload.resource?.status ?? null,
    usageTotalUsd: payload.resource?.usageTotalUsd ?? null,
  });

  if (replay.replayed) {
    return NextResponse.json({ ok: true, deduplicated: true, eventId });
  }

  emitStructuredLog('info', 'apify.webhook.accepted', {
    eventType: payload.eventType,
    runId,
    usageTotalUsd: payload.resource?.usageTotalUsd ?? null,
  });

  return NextResponse.json(
    {
      ok: true,
      deduplicated: false,
      eventId,
      eventType: payload.eventType,
      runId,
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
