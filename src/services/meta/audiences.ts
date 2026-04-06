/**
 * Meta Audience Manager - Lookalikes, retargeting, overlap detection, segment analysis
 * Tasks 64-71
 */

import { prisma } from '@/lib/db';
import { decrypt } from '@/lib/encryption';
import { createHash } from 'crypto';
import { MetaAdsClient } from './client';
import type { AudienceType } from '@prisma/client';

// ── Types ───────────────────────────────────────────────────

interface LookalikeParams {
  workspaceId: string;
  name: string;
  sourceAudienceId: string;
  country: string;
  ratio: number; // 0.01 = top 1%, 0.05 = top 5%
}

interface RetargetingParams {
  workspaceId: string;
  name: string;
  type: 'visitors' | 'add_to_cart' | 'checkout' | 'purchase';
  retentionDays: number; // 1-180
  excludePurchasers?: boolean;
}

interface OverlapResult {
  audienceA: string;
  audienceB: string;
  estimatedOverlapPct: number;
  recommendation: string;
}

interface AgeGenderSegment {
  segment: string; // "25-34_male"
  impressions: number;
  clicks: number;
  spend: number;
  conversions: number;
  ctr: number;
  roas: number;
  cpa: number;
}

// ── Helper ──────────────────────────────────────────────────

async function getMetaClient(workspaceId: string): Promise<{
  client: MetaAdsClient;
  pixelId: string | null;
}> {
  const workspace = await prisma.workspace.findUniqueOrThrow({
    where: { id: workspaceId },
    select: {
      metaAdAccountId: true,
      metaAccessToken: true,
      metaPixelId: true,
    },
  });

  if (!workspace.metaAdAccountId || !workspace.metaAccessToken) {
    throw new Error(`Workspace ${workspaceId} has no Meta Ads connection`);
  }

  const accessToken = decrypt(workspace.metaAccessToken);
  return {
    client: new MetaAdsClient(accessToken, workspace.metaAdAccountId),
    pixelId: workspace.metaPixelId ?? null,
  };
}

function sha256Hash(value: string): string {
  return createHash('sha256').update(value.trim().toLowerCase()).digest('hex');
}

// ── Create Lookalike Audience (Task 65) ─────────────────────

export async function createLookalikeAudience(
  params: LookalikeParams
): Promise<string> {
  const { client } = await getMetaClient(params.workspaceId);
  const adAccountId = client.getAdAccountId();

  // Look up the source audience's Meta ID
  const sourceAudience = await prisma.audience.findUniqueOrThrow({
    where: { id: params.sourceAudienceId },
    select: { metaId: true },
  });

  if (!sourceAudience.metaId) {
    throw new Error('Source audience has no Meta ID');
  }

  const response = await client.post<{ id: string }>(
    `${adAccountId}/customaudiences`,
    {
      name: params.name,
      subtype: 'LOOKALIKE',
      origin_audience_id: sourceAudience.metaId,
      lookalike_spec: JSON.stringify({
        type: 'similarity',
        country: params.country,
        ratio: params.ratio,
      }),
    }
  );

  const audience = await prisma.audience.create({
    data: {
      workspaceId: params.workspaceId,
      metaId: response.id,
      name: params.name,
      type: 'LOOKALIKE',
      description: `Lookalike from source ${params.sourceAudienceId}, ${params.ratio * 100}% in ${params.country}`,
    },
  });

  return audience.id;
}

// ── Create Lookalike from Top Purchasers ────────────────────

export async function createLookalikeFromTopPurchasers(
  workspaceId: string,
  name: string,
  country: string,
  ratio: number = 0.01
): Promise<string> {
  const { client } = await getMetaClient(workspaceId);
  const adAccountId = client.getAdAccountId();

  // Get top purchasers by revenue
  const topCustomers = await prisma.order.groupBy({
    by: ['customerEmail'],
    where: {
      workspaceId,
      customerEmail: { not: null },
      financialStatus: 'PAID',
    },
    _sum: { totalPrice: true },
    _count: { id: true },
    orderBy: { _sum: { totalPrice: 'desc' } },
    take: 1000, // Top 1000 customers
  });

  const emails = topCustomers
    .filter((c) => c.customerEmail)
    .map((c) => sha256Hash(c.customerEmail!));

  if (emails.length === 0) {
    throw new Error('No customer emails found for lookalike audience');
  }

  // Create custom audience from customer list
  const sourceResponse = await client.post<{ id: string }>(
    `${adAccountId}/customaudiences`,
    {
      name: `${name} - Source (Top Purchasers)`,
      subtype: 'CUSTOM',
      customer_file_source: 'USER_PROVIDED_ONLY',
    }
  );

  // Upload customer list
  // Meta expects batches of up to 10000 records
  const batchSize = 10000;
  for (let i = 0; i < emails.length; i += batchSize) {
    const batch = emails.slice(i, i + batchSize);

    await client.post(`${sourceResponse.id}/users`, {
      payload: {
        schema: ['EMAIL_SHA256'],
        data: batch.map((email) => [email]),
      },
    });
  }

  // Store source audience
  const sourceAudience = await prisma.audience.create({
    data: {
      workspaceId,
      metaId: sourceResponse.id,
      name: `${name} - Source (Top Purchasers)`,
      type: 'CUSTOM',
      size: emails.length,
      description: `Top ${emails.length} purchasers by revenue`,
    },
  });

  // Now create lookalike from source
  const lookalikeResponse = await client.post<{ id: string }>(
    `${adAccountId}/customaudiences`,
    {
      name,
      subtype: 'LOOKALIKE',
      origin_audience_id: sourceResponse.id,
      lookalike_spec: JSON.stringify({
        type: 'similarity',
        country,
        ratio,
      }),
    }
  );

  const audience = await prisma.audience.create({
    data: {
      workspaceId,
      metaId: lookalikeResponse.id,
      name,
      type: 'LOOKALIKE',
      description: `Lookalike ${ratio * 100}% from top ${emails.length} purchasers in ${country}`,
    },
  });

  return audience.id;
}

// ── Create Retargeting Audience (Task 66-67) ────────────────

export async function createRetargetingAudience(
  params: RetargetingParams
): Promise<string> {
  const { client, pixelId } = await getMetaClient(params.workspaceId);
  const adAccountId = client.getAdAccountId();

  if (!pixelId) {
    throw new Error('Meta Pixel not configured for retargeting audiences');
  }

  const eventMap: Record<string, { events: string[]; audienceType: AudienceType }> = {
    visitors: {
      events: ['PageView'],
      audienceType: 'RETARGETING_VISITORS',
    },
    add_to_cart: {
      events: ['AddToCart'],
      audienceType: 'RETARGETING_ATC',
    },
    checkout: {
      events: ['InitiateCheckout'],
      audienceType: 'RETARGETING_CHECKOUT',
    },
    purchase: {
      events: ['Purchase'],
      audienceType: 'CUSTOM',
    },
  };

  const config = eventMap[params.type];
  if (!config) {
    throw new Error(`Unknown retargeting type: ${params.type}`);
  }

  const rule = {
    inclusions: {
      operator: 'or',
      rules: config.events.map((event) => ({
        event_sources: [{ id: pixelId, type: 'pixel' }],
        retention_seconds: params.retentionDays * 86400,
        filter: {
          operator: 'and',
          filters: [
            {
              field: 'event',
              operator: 'eq',
              value: event,
            },
          ],
        },
      })),
    },
    ...(params.excludePurchasers && {
      exclusions: {
        operator: 'or',
        rules: [
          {
            event_sources: [{ id: pixelId, type: 'pixel' }],
            retention_seconds: params.retentionDays * 86400,
            filter: {
              operator: 'and',
              filters: [
                {
                  field: 'event',
                  operator: 'eq',
                  value: 'Purchase',
                },
              ],
            },
          },
        ],
      },
    }),
  };

  const response = await client.post<{ id: string }>(
    `${adAccountId}/customaudiences`,
    {
      name: params.name,
      subtype: 'WEBSITE',
      rule: JSON.stringify(rule),
      retention_days: params.retentionDays,
      prefill: true,
    }
  );

  const audience = await prisma.audience.create({
    data: {
      workspaceId: params.workspaceId,
      metaId: response.id,
      name: params.name,
      type: config.audienceType,
      description: `${params.type} retargeting, ${params.retentionDays}d window${params.excludePurchasers ? ', excl. purchasers' : ''}`,
    },
  });

  return audience.id;
}

// ── Task 68: Detect Audience Overlap ────────────────────────

export async function detectOverlap(
  workspaceId: string,
  audienceIdA: string,
  audienceIdB: string
): Promise<OverlapResult> {
  const { client } = await getMetaClient(workspaceId);

  const audienceA = await prisma.audience.findUniqueOrThrow({
    where: { id: audienceIdA },
    select: { metaId: true, name: true, size: true },
  });

  const audienceB = await prisma.audience.findUniqueOrThrow({
    where: { id: audienceIdB },
    select: { metaId: true, name: true, size: true },
  });

  if (!audienceA.metaId || !audienceB.metaId) {
    throw new Error('Both audiences must be synced to Meta');
  }

  // Use Meta's audience overlap endpoint
  // GET /{audience_id}/delivery_estimate with targeting that uses both audiences
  const estimateA = await client.get<{
    data: Array<{ estimate_mau_lower_bound: number; estimate_mau_upper_bound: number }>;
  }>(`${audienceA.metaId}/delivery_estimate`, {
    targeting_spec: JSON.stringify({
      custom_audiences: [{ id: audienceA.metaId }],
    }),
    optimization_goal: 'REACH',
  });

  const estimateB = await client.get<{
    data: Array<{ estimate_mau_lower_bound: number; estimate_mau_upper_bound: number }>;
  }>(`${audienceB.metaId}/delivery_estimate`, {
    targeting_spec: JSON.stringify({
      custom_audiences: [{ id: audienceB.metaId }],
    }),
    optimization_goal: 'REACH',
  });

  const estimateCombined = await client.get<{
    data: Array<{ estimate_mau_lower_bound: number; estimate_mau_upper_bound: number }>;
  }>(`${audienceA.metaId}/delivery_estimate`, {
    targeting_spec: JSON.stringify({
      custom_audiences: [{ id: audienceA.metaId }, { id: audienceB.metaId }],
    }),
    optimization_goal: 'REACH',
  });

  // Estimate overlap using inclusion-exclusion principle
  const sizeA =
    (estimateA.data[0]?.estimate_mau_lower_bound ?? 0) +
    (estimateA.data[0]?.estimate_mau_upper_bound ?? 0) / 2;
  const sizeB =
    (estimateB.data[0]?.estimate_mau_lower_bound ?? 0) +
    (estimateB.data[0]?.estimate_mau_upper_bound ?? 0) / 2;
  const sizeCombined =
    (estimateCombined.data[0]?.estimate_mau_lower_bound ?? 0) +
    (estimateCombined.data[0]?.estimate_mau_upper_bound ?? 0) / 2;

  // overlap = A + B - Combined
  const overlapSize = Math.max(0, sizeA + sizeB - sizeCombined);
  const smallerSize = Math.min(sizeA, sizeB);
  const overlapPct = smallerSize > 0 ? (overlapSize / smallerSize) * 100 : 0;

  // Update overlap data in DB
  await prisma.audience.update({
    where: { id: audienceIdA },
    data: {
      overlapsWith: { push: audienceIdB },
      overlapPct: Math.max(audienceA.size ? overlapPct : overlapPct, 0),
    },
  });

  let recommendation: string;
  if (overlapPct > 50) {
    recommendation = `High overlap (${overlapPct.toFixed(1)}%) — consider merging these audiences or excluding one from the other to reduce auction competition.`;
  } else if (overlapPct > 25) {
    recommendation = `Moderate overlap (${overlapPct.toFixed(1)}%) — add exclusion audiences to reduce wasted spend on overlapping users.`;
  } else {
    recommendation = `Low overlap (${overlapPct.toFixed(1)}%) — these audiences are well segmented, safe to run in parallel.`;
  }

  return {
    audienceA: audienceIdA,
    audienceB: audienceIdB,
    estimatedOverlapPct: Math.round(overlapPct * 10) / 10,
    recommendation,
  };
}

// ── Task 69: Exclude Converted Customers ────────────────────

export async function excludeConverted(
  workspaceId: string,
  adSetId: string
): Promise<{ audienceId: string; customersExcluded: number }> {
  const { client } = await getMetaClient(workspaceId);
  const adAccountId = client.getAdAccountId();

  // Get all purchasers
  const purchaserEmails = await prisma.order.findMany({
    where: {
      workspaceId,
      financialStatus: 'PAID',
      customerEmail: { not: null },
    },
    select: { customerEmail: true },
    distinct: ['customerEmail'],
  });

  const emails = purchaserEmails
    .filter((p) => p.customerEmail)
    .map((p) => sha256Hash(p.customerEmail!));

  if (emails.length === 0) {
    throw new Error('No purchaser emails found for exclusion');
  }

  // Create or update exclusion audience
  const exclusionName = `ADLOOP - Purchasers Exclusion (${workspaceId.slice(0, 8)})`;

  let audience = await prisma.audience.findFirst({
    where: {
      workspaceId,
      name: exclusionName,
    },
  });

  let metaAudienceId: string;

  if (audience?.metaId) {
    // Replace existing audience users
    metaAudienceId = audience.metaId;
    await client.post(`${metaAudienceId}/users`, {
      payload: {
        schema: ['EMAIL_SHA256'],
        data: emails.map((e) => [e]),
      },
    });

    await prisma.audience.update({
      where: { id: audience.id },
      data: { size: emails.length },
    });
  } else {
    // Create new exclusion audience
    const response = await client.post<{ id: string }>(
      `${adAccountId}/customaudiences`,
      {
        name: exclusionName,
        subtype: 'CUSTOM',
        customer_file_source: 'USER_PROVIDED_ONLY',
      }
    );

    metaAudienceId = response.id;

    await client.post(`${metaAudienceId}/users`, {
      payload: {
        schema: ['EMAIL_SHA256'],
        data: emails.map((e) => [e]),
      },
    });

    audience = await prisma.audience.create({
      data: {
        workspaceId,
        metaId: metaAudienceId,
        name: exclusionName,
        type: 'CUSTOM',
        size: emails.length,
        description: 'Auto-generated purchaser exclusion list',
      },
    });
  }

  // Apply exclusion to the adset
  const adSet = await prisma.adSet.findUniqueOrThrow({
    where: { id: adSetId },
    select: { metaId: true, targetingJson: true },
  });

  if (adSet.metaId) {
    const currentTargeting = (adSet.targetingJson ?? {}) as Record<string, unknown>;
    const excludedAudiences = (
      currentTargeting.excluded_custom_audiences as Array<{ id: string }> ?? []
    ).filter((a) => a.id !== metaAudienceId);

    excludedAudiences.push({ id: metaAudienceId });

    await client.post(adSet.metaId, {
      targeting: {
        ...currentTargeting,
        excluded_custom_audiences: excludedAudiences,
      },
    });

    await prisma.adSet.update({
      where: { id: adSetId },
      data: {
        targetingJson: {
          ...currentTargeting,
          excluded_custom_audiences: excludedAudiences,
        },
      },
    });
  }

  // Log decision
  await prisma.agentDecision.create({
    data: {
      workspaceId,
      decisionType: 'AUDIENCE_EXCLUDED',
      severity: 'INFO',
      entityType: 'AdSet',
      entityId: adSetId,
      reason: `Excluded ${emails.length} converted customers from ad set to reduce wasted spend`,
      detailsJson: {
        audienceId: audience.id,
        metaAudienceId,
        customersExcluded: emails.length,
      },
    },
  });

  return { audienceId: audience.id, customersExcluded: emails.length };
}

// ── Task 64: Get Top Performing Segments ────────────────────

export async function getTopSegments(
  workspaceId: string,
  options: {
    minImpressions?: number;
    sortBy?: 'roas' | 'ctr' | 'conversions';
    limit?: number;
  } = {}
): Promise<AgeGenderSegment[]> {
  const {
    minImpressions = 100,
    sortBy = 'roas',
    limit = 10,
  } = options;

  // Get all metric snapshots with ageGenderJson
  const snapshots = await prisma.metricSnapshot.findMany({
    where: {
      workspaceId,
      ageGenderJson: { not: null },
    },
    select: { ageGenderJson: true },
  });

  // Aggregate across all snapshots
  const segmentMap = new Map<string, {
    impressions: number;
    clicks: number;
    spend: number;
    conversions: number;
    revenue: number;
  }>();

  for (const snapshot of snapshots) {
    const ageGender = snapshot.ageGenderJson as Record<string, {
      impressions?: number;
      clicks?: number;
      spend?: number;
      conversions?: number;
      revenue?: number;
      roas?: number;
    }>;

    if (!ageGender) continue;

    for (const [segment, data] of Object.entries(ageGender)) {
      const existing = segmentMap.get(segment) ?? {
        impressions: 0,
        clicks: 0,
        spend: 0,
        conversions: 0,
        revenue: 0,
      };

      existing.impressions += data.impressions ?? 0;
      existing.clicks += data.clicks ?? 0;
      existing.spend += data.spend ?? 0;
      existing.conversions += data.conversions ?? 0;
      // Estimate revenue from ROAS if not directly available
      existing.revenue += data.revenue ?? (data.roas ?? 0) * (data.spend ?? 0);

      segmentMap.set(segment, existing);
    }
  }

  // Convert to array with computed metrics
  const segments: AgeGenderSegment[] = [];

  for (const [segment, data] of segmentMap) {
    if (data.impressions < minImpressions) continue;

    segments.push({
      segment,
      impressions: data.impressions,
      clicks: data.clicks,
      spend: data.spend,
      conversions: data.conversions,
      ctr: data.impressions > 0 ? (data.clicks / data.impressions) * 100 : 0,
      roas: data.spend > 0 ? data.revenue / data.spend : 0,
      cpa: data.conversions > 0 ? data.spend / data.conversions : Infinity,
    });
  }

  // Sort by requested metric
  segments.sort((a, b) => {
    switch (sortBy) {
      case 'roas':
        return b.roas - a.roas;
      case 'ctr':
        return b.ctr - a.ctr;
      case 'conversions':
        return b.conversions - a.conversions;
      default:
        return b.roas - a.roas;
    }
  });

  return segments.slice(0, limit);
}

// ── Detect All Overlaps for Workspace ───────────────────────

export async function detectAllOverlaps(
  workspaceId: string
): Promise<OverlapResult[]> {
  const audiences = await prisma.audience.findMany({
    where: {
      workspaceId,
      metaId: { not: null },
    },
    select: { id: true, metaId: true, name: true },
  });

  const results: OverlapResult[] = [];

  // Compare all pairs
  for (let i = 0; i < audiences.length; i++) {
    for (let j = i + 1; j < audiences.length; j++) {
      try {
        const result = await detectOverlap(
          workspaceId,
          audiences[i].id,
          audiences[j].id
        );
        results.push(result);
      } catch {
        // Skip pairs that fail (audience might be too small or deleted)
        continue;
      }
    }
  }

  return results.sort((a, b) => b.estimatedOverlapPct - a.estimatedOverlapPct);
}
