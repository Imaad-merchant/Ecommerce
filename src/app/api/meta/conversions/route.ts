import { NextRequest } from 'next/server';
import { z } from 'zod';
import { createHash } from 'crypto';
import { prisma } from '@/lib/db';
import { decrypt } from '@/lib/encryption';
import { requireWorkspace, apiSuccess, apiError } from '@/lib/api';

const ConversionEventSchema = z.object({
  eventName: z.enum(['Purchase', 'AddToCart', 'InitiateCheckout', 'ViewContent', 'Lead']),
  eventTime: z.number().int(), // Unix timestamp
  eventSourceUrl: z.string().url().optional(),
  actionSource: z.enum(['website', 'app', 'phone_call', 'chat', 'email', 'other']).default('website'),
  userData: z.object({
    email: z.string().email().optional(),
    phone: z.string().optional(),
    fbclid: z.string().optional(),
    fbp: z.string().optional(), // _fbp cookie
    fbc: z.string().optional(), // _fbc cookie
    clientIpAddress: z.string().optional(),
    clientUserAgent: z.string().optional(),
    externalId: z.string().optional(),
  }),
  customData: z.object({
    currency: z.string().default('USD'),
    value: z.number().optional(),
    contentIds: z.array(z.string()).optional(),
    contentType: z.string().optional(),
    orderId: z.string().optional(),
    numItems: z.number().int().optional(),
  }).optional(),
});

const ConversionsSchema = z.object({
  events: z.array(ConversionEventSchema).min(1).max(1000),
  testEventCode: z.string().optional(), // For Meta test events
});

// ── POST /api/meta/conversions ─────────────────────────────────
// Task 15: Server-side conversion events relayed to Meta Conversions API
export async function POST(req: NextRequest) {
  try {
    const session = await requireWorkspace();
    const body = await req.json();
    const parsed = ConversionsSchema.safeParse(body);

    if (!parsed.success) {
      return apiError('Validation failed', 400, { issues: parsed.error.issues });
    }

    const { events, testEventCode } = parsed.data;
    const workspaceId = session.user.workspaceId;

    // Get workspace Meta credentials
    const workspace = await prisma.workspace.findUnique({
      where: { id: workspaceId },
      select: { metaAccessToken: true, metaPixelId: true },
    });

    if (!workspace?.metaAccessToken || !workspace?.metaPixelId) {
      return apiError('Meta Pixel not connected. Connect Meta in settings.', 400);
    }

    const accessToken = decrypt(workspace.metaAccessToken);

    // Transform events for Meta Conversions API
    const metaEvents = events.map((event) => {
      const userData: Record<string, string | string[]> = {};

      // Hash PII fields with SHA-256 (Meta requirement)
      if (event.userData.email) {
        userData.em = [hashForMeta(event.userData.email.toLowerCase().trim())];
      }
      if (event.userData.phone) {
        userData.ph = [hashForMeta(event.userData.phone.replace(/\D/g, ''))];
      }
      if (event.userData.fbclid) userData.fbc = event.userData.fbc || `fb.1.${event.eventTime}.${event.userData.fbclid}`;
      if (event.userData.fbp) userData.fbp = event.userData.fbp;
      if (event.userData.clientIpAddress) userData.client_ip_address = event.userData.clientIpAddress;
      if (event.userData.clientUserAgent) userData.client_user_agent = event.userData.clientUserAgent;
      if (event.userData.externalId) userData.external_id = [hashForMeta(event.userData.externalId)];

      return {
        event_name: event.eventName,
        event_time: event.eventTime,
        event_source_url: event.eventSourceUrl,
        action_source: event.actionSource,
        user_data: userData,
        custom_data: event.customData
          ? {
              currency: event.customData.currency,
              value: event.customData.value,
              content_ids: event.customData.contentIds,
              content_type: event.customData.contentType,
              order_id: event.customData.orderId,
              num_items: event.customData.numItems,
            }
          : undefined,
      };
    });

    // Send to Meta Conversions API
    const metaPayload: Record<string, unknown> = {
      data: metaEvents,
      access_token: accessToken,
    };

    if (testEventCode) {
      metaPayload.test_event_code = testEventCode;
    }

    const metaRes = await fetch(
      `https://graph.facebook.com/v19.0/${workspace.metaPixelId}/events`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(metaPayload),
      }
    );

    const metaResult = (await metaRes.json()) as {
      events_received?: number;
      messages?: string[];
      fbtrace_id?: string;
      error?: { message: string; code: number };
    };

    if (!metaRes.ok || metaResult.error) {
      console.error('[Meta CAPI]', metaResult.error);
      return apiError(
        `Meta Conversions API error: ${metaResult.error?.message || 'Unknown error'}`,
        502
      );
    }

    // Track usage
    const month = new Date().toISOString().slice(0, 7);
    await prisma.usageRecord.upsert({
      where: { workspaceId_month: { workspaceId, month } },
      create: { workspaceId, month, apiCalls: events.length },
      update: { apiCalls: { increment: events.length } },
    });

    return apiSuccess({
      eventsReceived: metaResult.events_received,
      messages: metaResult.messages,
      fbtrace_id: metaResult.fbtrace_id,
    });
  } catch (err) {
    if (err instanceof Response || (err && typeof err === 'object' && 'status' in err)) return err as Response;
    console.error('[POST /api/meta/conversions]', err);
    return apiError('Failed to send conversion events', 500);
  }
}

function hashForMeta(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}
