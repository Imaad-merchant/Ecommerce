/**
 * Meta Insights Service - Ad-level metrics + audience breakdowns
 */

import { prisma } from '@/lib/db';
import { decrypt } from '@/lib/encryption';
import { Prisma } from '@prisma/client';
import { MetaAdsClient } from './client';

// ── Types ───────────────────────────────────────────────────

interface MetaInsightRow {
  ad_id: string;
  adset_id: string;
  campaign_id: string;
  date_start: string;
  date_stop: string;
  impressions: string;
  reach: string;
  clicks: string;
  spend: string;
  frequency: string;
  ctr: string;
  cpc: string;
  actions?: Array<{ action_type: string; value: string }>;
  cost_per_action_type?: Array<{ action_type: string; value: string }>;
}

interface AudienceBreakdownRow {
  adset_id: string;
  age?: string;
  gender?: string;
  publisher_platform?: string;
  device_platform?: string;
  impressions: string;
  clicks: string;
  spend: string;
  actions?: Array<{ action_type: string; value: string }>;
  ctr: string;
}

interface AgeGenderEntry {
  impressions: number;
  clicks: number;
  spend: number;
  conversions: number;
  ctr: number;
  roas: number;
}

// ── Helper ──────────────────────────────────────────────────

async function getMetaClient(workspaceId: string): Promise<MetaAdsClient> {
  const workspace = await prisma.workspace.findUniqueOrThrow({
    where: { id: workspaceId },
    select: { metaAdAccountId: true, metaAccessToken: true },
  });

  if (!workspace.metaAdAccountId || !workspace.metaAccessToken) {
    throw new Error(`Workspace ${workspaceId} has no Meta connection`);
  }

  const accessToken = decrypt(workspace.metaAccessToken);
  return new MetaAdsClient(accessToken, workspace.metaAdAccountId);
}

function extractActionValue(
  actions: Array<{ action_type: string; value: string }> | undefined,
  actionType: string
): number {
  if (!actions) return 0;
  const action = actions.find((a) => a.action_type === actionType);
  return action ? parseInt(action.value, 10) : 0;
}

// ── Fetch Ad-Level Insights ─────────────────────────────────

export async function fetchInsights(
  workspaceId: string,
  dateRange: { since: string; until: string },
  level: 'ad' | 'adset' | 'campaign' = 'ad'
): Promise<{ snapshots: number; updated: number }> {
  const client = await getMetaClient(workspaceId);
  const adAccountId = client.getAdAccountId();

  const fields = [
    'ad_id',
    'adset_id',
    'campaign_id',
    'impressions',
    'reach',
    'clicks',
    'spend',
    'frequency',
    'ctr',
    'cpc',
    'actions',
    'cost_per_action_type',
  ].join(',');

  const insights = await client.getAllPages<MetaInsightRow>(
    `${adAccountId}/insights`,
    {
      fields,
      level,
      time_range: JSON.stringify({
        since: dateRange.since,
        until: dateRange.until,
      }),
      time_increment: '1',
      limit: '500',
    }
  );

  let snapshotCount = 0;
  let updatedCount = 0;

  for (const row of insights) {
    const date = new Date(row.date_start);
    const impressions = parseInt(row.impressions, 10) || 0;
    const reach = parseInt(row.reach, 10) || 0;
    const clicks = parseInt(row.clicks, 10) || 0;
    const spend = parseFloat(row.spend) || 0;
    const frequency = parseFloat(row.frequency) || 0;
    const ctr = parseFloat(row.ctr) || 0;
    const cpc = parseFloat(row.cpc) || 0;

    const purchases = extractActionValue(row.actions, 'purchase');
    const addToCarts = extractActionValue(row.actions, 'add_to_cart');
    const purchaseValue = row.actions?.find(
      (a) => a.action_type === 'purchase'
    );
    const revenue = purchaseValue
      ? parseFloat(purchaseValue.value)
      : 0;

    const costPerPurchase = row.cost_per_action_type?.find(
      (a) => a.action_type === 'purchase'
    );
    const cpa = costPerPurchase ? parseFloat(costPerPurchase.value) : null;
    const roas = spend > 0 ? revenue / spend : 0;

    // Find matching local ad
    const localAd = await prisma.ad.findFirst({
      where: { metaId: row.ad_id, workspaceId },
      select: { id: true, variantId: true },
    });

    // Upsert metric snapshot
    if (localAd) {
      await prisma.metricSnapshot.upsert({
        where: {
          adId_date_hour: {
            adId: localAd.id,
            date,
            hour: 0, // daily level
          },
        },
        create: {
          workspaceId,
          adId: localAd.id,
          metaAdId: row.ad_id,
          metaAdSetId: row.adset_id,
          metaCampaignId: row.campaign_id,
          date,
          hour: 0,
          impressions,
          reach,
          clicks,
          spend,
          conversions: purchases,
          revenue,
          addToCarts,
          purchases,
          frequency,
          ctr,
          cpc,
          cpa,
          roas,
        },
        update: {
          impressions,
          reach,
          clicks,
          spend,
          conversions: purchases,
          revenue,
          addToCarts,
          purchases,
          frequency,
          ctr,
          cpc,
          cpa,
          roas,
          fetchedAt: new Date(),
        },
      });
      snapshotCount++;
    } else {
      // Store even without local ad (for campaigns created outside ADLOOP)
      await prisma.metricSnapshot.create({
        data: {
          workspaceId,
          metaAdId: row.ad_id,
          metaAdSetId: row.adset_id,
          metaCampaignId: row.campaign_id,
          date,
          hour: 0,
          impressions,
          reach,
          clicks,
          spend,
          conversions: purchases,
          revenue,
          addToCarts,
          purchases,
          frequency,
          ctr,
          cpc,
          cpa,
          roas,
        },
      });
      snapshotCount++;
    }

    // Update variant aggregate metrics
    if (localAd?.variantId) {
      updatedCount++;
    }
  }

  // Batch update variant aggregates
  await updateVariantAggregates(workspaceId);

  return { snapshots: snapshotCount, updated: updatedCount };
}

// ── Task 64: Audience Breakdown ─────────────────────────────

export async function fetchAudienceBreakdown(
  workspaceId: string,
  dateRange: { since: string; until: string }
): Promise<{ adSetsUpdated: number }> {
  const client = await getMetaClient(workspaceId);
  const adAccountId = client.getAdAccountId();

  let adSetsUpdated = 0;

  // Fetch age+gender breakdown
  const ageGenderInsights = await client.getAllPages<AudienceBreakdownRow>(
    `${adAccountId}/insights`,
    {
      fields: 'adset_id,impressions,clicks,spend,actions,ctr',
      level: 'adset',
      breakdowns: 'age,gender',
      time_range: JSON.stringify({
        since: dateRange.since,
        until: dateRange.until,
      }),
      limit: '500',
    }
  );

  // Group by adset
  const adSetAgeGender = new Map<string, Record<string, AgeGenderEntry>>();

  for (const row of ageGenderInsights) {
    if (!row.age || !row.gender) continue;

    const key = `${row.age}_${row.gender}`;
    if (!adSetAgeGender.has(row.adset_id)) {
      adSetAgeGender.set(row.adset_id, {});
    }

    const bucket = adSetAgeGender.get(row.adset_id)!;
    const impressions = parseInt(row.impressions, 10) || 0;
    const clicks = parseInt(row.clicks, 10) || 0;
    const spend = parseFloat(row.spend) || 0;
    const conversions = extractActionValue(row.actions, 'purchase');
    const purchaseValue = row.actions?.find((a) => a.action_type === 'purchase');
    const revenue = purchaseValue ? parseFloat(purchaseValue.value) : 0;

    bucket[key] = {
      impressions,
      clicks,
      spend,
      conversions,
      ctr: impressions > 0 ? (clicks / impressions) * 100 : 0,
      roas: spend > 0 ? revenue / spend : 0,
    };
  }

  // Fetch placement breakdown
  const placementInsights = await client.getAllPages<AudienceBreakdownRow>(
    `${adAccountId}/insights`,
    {
      fields: 'adset_id,impressions,clicks,spend,actions',
      level: 'adset',
      breakdowns: 'publisher_platform',
      time_range: JSON.stringify({
        since: dateRange.since,
        until: dateRange.until,
      }),
      limit: '500',
    }
  );

  const adSetPlacement = new Map<string, Record<string, { impressions: number; clicks: number; spend: number }>>();
  for (const row of placementInsights) {
    if (!row.publisher_platform) continue;
    if (!adSetPlacement.has(row.adset_id)) {
      adSetPlacement.set(row.adset_id, {});
    }
    adSetPlacement.get(row.adset_id)![row.publisher_platform] = {
      impressions: parseInt(row.impressions, 10) || 0,
      clicks: parseInt(row.clicks, 10) || 0,
      spend: parseFloat(row.spend) || 0,
    };
  }

  // Fetch device breakdown
  const deviceInsights = await client.getAllPages<AudienceBreakdownRow>(
    `${adAccountId}/insights`,
    {
      fields: 'adset_id,impressions,clicks,spend',
      level: 'adset',
      breakdowns: 'device_platform',
      time_range: JSON.stringify({
        since: dateRange.since,
        until: dateRange.until,
      }),
      limit: '500',
    }
  );

  const adSetDevice = new Map<string, Record<string, { impressions: number; clicks: number; spend: number }>>();
  for (const row of deviceInsights) {
    if (!row.device_platform) continue;
    if (!adSetDevice.has(row.adset_id)) {
      adSetDevice.set(row.adset_id, {});
    }
    adSetDevice.get(row.adset_id)![row.device_platform] = {
      impressions: parseInt(row.impressions, 10) || 0,
      clicks: parseInt(row.clicks, 10) || 0,
      spend: parseFloat(row.spend) || 0,
    };
  }

  // Store all breakdowns in AdSet.insightsJson and MetricSnapshot.ageGenderJson
  const allMetaAdSetIds = new Set([
    ...adSetAgeGender.keys(),
    ...adSetPlacement.keys(),
    ...adSetDevice.keys(),
  ]);

  for (const metaAdSetId of allMetaAdSetIds) {
    const localAdSet = await prisma.adSet.findFirst({
      where: { metaId: metaAdSetId, workspaceId },
      select: { id: true },
    });

    if (localAdSet) {
      const insightsData = {
        ageGender: adSetAgeGender.get(metaAdSetId) ?? {},
        placement: adSetPlacement.get(metaAdSetId) ?? {},
        device: adSetDevice.get(metaAdSetId) ?? {},
      };

      await prisma.adSet.update({
        where: { id: localAdSet.id },
        data: { insightsJson: insightsData },
      });
      adSetsUpdated++;
    }

    // Also store ageGenderJson on latest MetricSnapshot for this adset
    const ageGenderData = adSetAgeGender.get(metaAdSetId);
    if (ageGenderData) {
      const latestSnapshot = await prisma.metricSnapshot.findFirst({
        where: { metaAdSetId, workspaceId },
        orderBy: { date: 'desc' },
        select: { id: true },
      });

      if (latestSnapshot) {
        await prisma.metricSnapshot.update({
          where: { id: latestSnapshot.id },
          data: { ageGenderJson: ageGenderData },
        });
      }
    }
  }

  return { adSetsUpdated };
}

// ── Update Variant Aggregates ───────────────────────────────

async function updateVariantAggregates(workspaceId: string): Promise<void> {
  // Get all active variants with ads
  const variants = await prisma.adVariant.findMany({
    where: {
      workspaceId,
      status: { in: ['ACTIVE', 'WINNER'] },
    },
    select: {
      id: true,
      ads: { select: { id: true } },
    },
  });

  for (const variant of variants) {
    if (variant.ads.length === 0) continue;

    const adIds = variant.ads.map((a) => a.id);

    // Aggregate all snapshots for this variant's ads
    const aggregate = await prisma.metricSnapshot.aggregate({
      where: { adId: { in: adIds } },
      _sum: {
        impressions: true,
        clicks: true,
        conversions: true,
        spend: true,
        revenue: true,
      },
    });

    await prisma.adVariant.update({
      where: { id: variant.id },
      data: {
        impressions: aggregate._sum.impressions ?? 0,
        clicks: aggregate._sum.clicks ?? 0,
        conversions: aggregate._sum.conversions ?? 0,
        spend: aggregate._sum.spend ?? new Prisma.Decimal(0),
        revenue: aggregate._sum.revenue ?? new Prisma.Decimal(0),
      },
    });

    // Update 7-day CTR trend
    const last7Days = new Date();
    last7Days.setDate(last7Days.getDate() - 7);

    const dailyMetrics = await prisma.metricSnapshot.groupBy({
      by: ['date'],
      where: {
        adId: { in: adIds },
        date: { gte: last7Days },
      },
      _sum: { impressions: true, clicks: true },
      orderBy: { date: 'asc' },
    });

    const ctr7dTrend = dailyMetrics.map((day) => {
      const imp = day._sum.impressions ?? 0;
      const clk = day._sum.clicks ?? 0;
      return imp > 0 ? (clk / imp) * 100 : 0;
    });

    await prisma.adVariant.update({
      where: { id: variant.id },
      data: { ctr7dTrend },
    });
  }
}
