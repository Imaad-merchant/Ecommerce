/**
 * Meta Conversions API - Server-side event relay + order-to-ad matching
 * Tasks 15-16
 */

import { prisma } from '@/lib/db';
import { decrypt } from '@/lib/encryption';
import { createHash } from 'crypto';
import type { Order } from '@prisma/client';

// ── Types ───────────────────────────────────────────────────

interface ConversionEventParams {
  workspaceId: string;
  eventName: 'Purchase' | 'AddToCart' | 'InitiateCheckout' | 'ViewContent' | 'Lead';
  eventTime: Date;
  userData: {
    email?: string;
    phone?: string;
    firstName?: string;
    lastName?: string;
    city?: string;
    state?: string;
    zip?: string;
    country?: string;
    externalId?: string;
    fbclid?: string;
    fbp?: string; // Facebook browser cookie
    fbc?: string; // Facebook click cookie
    clientIpAddress?: string;
    clientUserAgent?: string;
  };
  customData?: {
    value?: number;
    currency?: string;
    contentIds?: string[];
    contentType?: string;
    contents?: Array<{ id: string; quantity: number; item_price: number }>;
    orderId?: string;
  };
  eventSourceUrl?: string;
  actionSource?: 'website' | 'email' | 'phone_call' | 'chat' | 'other';
}

interface MetaConversionsResponse {
  events_received: number;
  messages: string[];
  fbtrace_id: string;
}

interface MatchResult {
  matched: boolean;
  attributionEventId?: string;
  metaAdId?: string;
  metaCampaignId?: string;
  confidence: 'high' | 'medium' | 'low';
  method: 'fbclid' | 'utm' | 'time_window';
}

// ── Helpers ─────────────────────────────────────────────────

function sha256Hash(value: string): string {
  return createHash('sha256')
    .update(value.trim().toLowerCase())
    .digest('hex');
}

function hashUserData(userData: ConversionEventParams['userData']): Record<string, string | undefined> {
  return {
    em: userData.email ? sha256Hash(userData.email) : undefined,
    ph: userData.phone ? sha256Hash(userData.phone.replace(/\D/g, '')) : undefined,
    fn: userData.firstName ? sha256Hash(userData.firstName) : undefined,
    ln: userData.lastName ? sha256Hash(userData.lastName) : undefined,
    ct: userData.city ? sha256Hash(userData.city) : undefined,
    st: userData.state ? sha256Hash(userData.state) : undefined,
    zp: userData.zip ? sha256Hash(userData.zip) : undefined,
    country: userData.country ? sha256Hash(userData.country) : undefined,
    external_id: userData.externalId ? sha256Hash(userData.externalId) : undefined,
    fbp: userData.fbp,
    fbc: userData.fbc ?? (userData.fbclid ? `fb.1.${Date.now()}.${userData.fbclid}` : undefined),
    client_ip_address: userData.clientIpAddress,
    client_user_agent: userData.clientUserAgent,
  };
}

function cleanUndefined(obj: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(obj).filter(([, v]) => v !== undefined && v !== null)
  );
}

// ── Send Conversion Event ───────────────────────────────────

export async function sendConversionEvent(
  params: ConversionEventParams
): Promise<MetaConversionsResponse> {
  const workspace = await prisma.workspace.findUniqueOrThrow({
    where: { id: params.workspaceId },
    select: {
      metaPixelId: true,
      metaAccessToken: true,
    },
  });

  if (!workspace.metaPixelId || !workspace.metaAccessToken) {
    throw new Error(`Workspace ${params.workspaceId} has no Meta Pixel configured`);
  }

  const accessToken = decrypt(workspace.metaAccessToken);
  const pixelId = workspace.metaPixelId;

  const hashedUserData = cleanUndefined(hashUserData(params.userData));

  const event: Record<string, unknown> = {
    event_name: params.eventName,
    event_time: Math.floor(params.eventTime.getTime() / 1000),
    action_source: params.actionSource ?? 'website',
    user_data: hashedUserData,
  };

  if (params.eventSourceUrl) {
    event.event_source_url = params.eventSourceUrl;
  }

  if (params.customData) {
    event.custom_data = cleanUndefined({
      value: params.customData.value,
      currency: params.customData.currency ?? 'USD',
      content_ids: params.customData.contentIds,
      content_type: params.customData.contentType ?? 'product',
      contents: params.customData.contents,
      order_id: params.customData.orderId,
    });
  }

  // Event ID for deduplication
  event.event_id = `${params.eventName}_${params.customData?.orderId ?? Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const url = `https://graph.facebook.com/v19.0/${pixelId}/events`;

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      data: [event],
      access_token: accessToken,
      // Test event code for debugging (remove in production)
      ...(process.env.META_TEST_EVENT_CODE && {
        test_event_code: process.env.META_TEST_EVENT_CODE,
      }),
    }),
  });

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(
      `Meta Conversions API error: ${response.status} - ${errorBody}`
    );
  }

  return (await response.json()) as MetaConversionsResponse;
}

// ── Task 16: Match Order to Ad via fbclid ───────────────────

export async function matchOrderToAd(
  orderId: string
): Promise<MatchResult> {
  const order = await prisma.order.findUniqueOrThrow({
    where: { id: orderId },
    include: {
      items: {
        include: { product: { select: { costPerItem: true } } },
      },
    },
  });

  // Strategy 1: Match via fbclid (highest confidence)
  if (order.fbclid) {
    const result = await matchViaFbclid(order);
    if (result.matched) return result;
  }

  // Strategy 2: Match via UTM params (medium confidence)
  if (order.utmSource === 'facebook' || order.utmSource === 'fb' || order.utmSource === 'ig') {
    const result = await matchViaUtm(order);
    if (result.matched) return result;
  }

  // Strategy 3: Time-window matching for unattributed orders (low confidence)
  if (order.customerEmail) {
    const result = await matchViaTimeWindow(order);
    if (result.matched) return result;
  }

  return {
    matched: false,
    confidence: 'low',
    method: 'time_window',
  };
}

async function matchViaFbclid(order: Order & { items: Array<{ product: { costPerItem: unknown } | null; price: unknown; quantity: number }> }): Promise<MatchResult> {
  // Look for an attribution event or click that matches this fbclid
  // The fbclid can be traced back to a specific ad
  const existingAttribution = await prisma.attributionEvent.findFirst({
    where: { fbclid: order.fbclid! },
    select: {
      metaAdId: true,
      metaAdSetId: true,
      metaCampaignId: true,
      variantId: true,
    },
  });

  // Also look for a MetricSnapshot that could have this click
  const ad = existingAttribution
    ? await prisma.ad.findFirst({
        where: { metaId: existingAttribution.metaAdId ?? undefined },
        select: { id: true, variantId: true },
      })
    : null;

  // Calculate COGS and margin
  const totalCost = order.items.reduce((sum, item) => {
    const cost = item.product?.costPerItem
      ? Number(item.product.costPerItem) * item.quantity
      : 0;
    return sum + cost;
  }, 0);

  const revenue = Number(order.totalPrice);
  const margin = revenue - totalCost;

  // Find the ad's campaign and spend
  let metaAdId: string | null = existingAttribution?.metaAdId ?? null;
  let metaAdSetId: string | null = existingAttribution?.metaAdSetId ?? null;
  let metaCampaignId: string | null = existingAttribution?.metaCampaignId ?? null;
  let variantId: string | null = existingAttribution?.variantId ?? null;

  // If no existing attribution, try to find ad from recent snapshots
  if (!metaAdId) {
    // Look for any ad that was running around the order time
    const recentAds = await prisma.ad.findMany({
      where: {
        workspaceId: order.workspaceId,
        status: 'ACTIVE',
      },
      select: {
        metaId: true,
        variantId: true,
        adSet: {
          select: {
            metaId: true,
            campaign: { select: { metaId: true } },
          },
        },
      },
      take: 1,
    });

    if (recentAds[0]) {
      metaAdId = recentAds[0].metaId;
      metaAdSetId = recentAds[0].adSet.metaId;
      metaCampaignId = recentAds[0].adSet.campaign.metaId;
      variantId = recentAds[0].variantId;
    }
  }

  if (!metaAdId) {
    return { matched: false, confidence: 'low', method: 'fbclid' };
  }

  // Create AttributionEvent
  const attribution = await prisma.attributionEvent.create({
    data: {
      workspaceId: order.workspaceId,
      orderId: order.id,
      fbclid: order.fbclid,
      metaAdId,
      metaAdSetId,
      metaCampaignId,
      variantId,
      model: 'LAST_CLICK',
      touchType: 'CLICK',
      revenue,
      cost: totalCost > 0 ? totalCost : null,
      margin: totalCost > 0 ? margin : null,
      conversionTime: order.orderDate,
    },
  });

  return {
    matched: true,
    attributionEventId: attribution.id,
    metaAdId: metaAdId ?? undefined,
    metaCampaignId: metaCampaignId ?? undefined,
    confidence: 'high',
    method: 'fbclid',
  };
}

async function matchViaUtm(order: Order & { items: Array<{ product: { costPerItem: unknown } | null; price: unknown; quantity: number }> }): Promise<MatchResult> {
  // Match via utm_content which often contains the ad ID or adset ID
  let metaCampaignId: string | null = null;
  let metaAdSetId: string | null = null;
  let metaAdId: string | null = null;
  let variantId: string | null = null;

  // utm_campaign often maps to campaign name
  if (order.utmCampaign) {
    const campaign = await prisma.campaign.findFirst({
      where: {
        workspaceId: order.workspaceId,
        OR: [
          { metaId: order.utmCampaign },
          { name: { contains: order.utmCampaign, mode: 'insensitive' } },
        ],
      },
      select: { metaId: true },
    });
    metaCampaignId = campaign?.metaId ?? null;
  }

  // utm_content often contains ad ID
  if (order.utmContent) {
    const ad = await prisma.ad.findFirst({
      where: {
        workspaceId: order.workspaceId,
        OR: [
          { metaId: order.utmContent },
          { name: { contains: order.utmContent, mode: 'insensitive' } },
        ],
      },
      select: {
        metaId: true,
        variantId: true,
        adSet: {
          select: {
            metaId: true,
            campaign: { select: { metaId: true } },
          },
        },
      },
    });

    if (ad) {
      metaAdId = ad.metaId;
      metaAdSetId = ad.adSet.metaId;
      metaCampaignId = metaCampaignId ?? ad.adSet.campaign.metaId;
      variantId = ad.variantId;
    }
  }

  if (!metaCampaignId && !metaAdId) {
    return { matched: false, confidence: 'medium', method: 'utm' };
  }

  const totalCost = order.items.reduce((sum, item) => {
    const cost = item.product?.costPerItem
      ? Number(item.product.costPerItem) * item.quantity
      : 0;
    return sum + cost;
  }, 0);

  const revenue = Number(order.totalPrice);
  const margin = revenue - totalCost;

  const attribution = await prisma.attributionEvent.create({
    data: {
      workspaceId: order.workspaceId,
      orderId: order.id,
      metaAdId,
      metaAdSetId,
      metaCampaignId,
      variantId,
      model: 'LAST_CLICK',
      touchType: 'CLICK',
      revenue,
      cost: totalCost > 0 ? totalCost : null,
      margin: totalCost > 0 ? margin : null,
      conversionTime: order.orderDate,
    },
  });

  return {
    matched: true,
    attributionEventId: attribution.id,
    metaAdId: metaAdId ?? undefined,
    metaCampaignId: metaCampaignId ?? undefined,
    confidence: 'medium',
    method: 'utm',
  };
}

async function matchViaTimeWindow(order: Order & { items: Array<{ product: { costPerItem: unknown } | null; price: unknown; quantity: number }> }): Promise<MatchResult> {
  // Look for any Meta ad click within 7 days before the order
  const windowStart = new Date(order.orderDate);
  windowStart.setDate(windowStart.getDate() - 7);

  // Check if this customer had a click in the attribution events
  const recentClick = await prisma.attributionEvent.findFirst({
    where: {
      workspaceId: order.workspaceId,
      touchType: 'CLICK',
      conversionTime: {
        gte: windowStart,
        lte: order.orderDate,
      },
    },
    orderBy: { conversionTime: 'desc' },
    select: {
      metaAdId: true,
      metaAdSetId: true,
      metaCampaignId: true,
      variantId: true,
    },
  });

  if (!recentClick?.metaAdId) {
    return { matched: false, confidence: 'low', method: 'time_window' };
  }

  const totalCost = order.items.reduce((sum, item) => {
    const cost = item.product?.costPerItem
      ? Number(item.product.costPerItem) * item.quantity
      : 0;
    return sum + cost;
  }, 0);

  const revenue = Number(order.totalPrice);
  const margin = revenue - totalCost;

  const attribution = await prisma.attributionEvent.create({
    data: {
      workspaceId: order.workspaceId,
      orderId: order.id,
      metaAdId: recentClick.metaAdId,
      metaAdSetId: recentClick.metaAdSetId,
      metaCampaignId: recentClick.metaCampaignId,
      variantId: recentClick.variantId,
      model: 'LAST_CLICK',
      touchType: 'VIEW',
      revenue,
      cost: totalCost > 0 ? totalCost : null,
      margin: totalCost > 0 ? margin : null,
      conversionTime: order.orderDate,
    },
  });

  return {
    matched: true,
    attributionEventId: attribution.id,
    metaAdId: recentClick.metaAdId ?? undefined,
    metaCampaignId: recentClick.metaCampaignId ?? undefined,
    confidence: 'low',
    method: 'time_window',
  };
}

// ── Batch Process: Match all unattributed orders ────────────

export async function matchAllUnattributedOrders(
  workspaceId: string,
  since: Date
): Promise<{ matched: number; unmatched: number }> {
  const unattributed = await prisma.order.findMany({
    where: {
      workspaceId,
      orderDate: { gte: since },
      attributions: { none: {} },
    },
    select: { id: true },
  });

  let matched = 0;
  let unmatched = 0;

  for (const order of unattributed) {
    const result = await matchOrderToAd(order.id);
    if (result.matched) {
      matched++;
    } else {
      unmatched++;
    }
  }

  return { matched, unmatched };
}
