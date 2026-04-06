import { Worker, Job } from 'bullmq';
import { PrismaClient } from '@prisma/client';
import { connection } from './queues';
import { decrypt } from '../lib/encryption';
import IORedis from 'ioredis';

const prisma = new PrismaClient();
const redis = new IORedis(process.env.REDIS_URL!);

// ── Task 23: Meta Insights Worker ─────────────────────────────
// Pull ad insights every 15 minutes. Fetch audience breakdowns.
// Update variant aggregates.

export function createMetaInsightsWorker() {
  const worker = new Worker(
    'meta-insights',
    async (job: Job) => {
      console.log(`[meta-insights] Starting insights fetch, job ${job.id}`);

      const workspaces = await prisma.workspace.findMany({
        where: {
          metaAccessToken: { not: null },
          metaAdAccountId: { not: null },
        },
        select: {
          id: true,
          metaAccessToken: true,
          metaAdAccountId: true,
        },
      });

      let synced = 0;
      let errored = 0;

      for (const workspace of workspaces) {
        try {
          const isKilled = await redis.get(`killswitch:${workspace.id}`);
          if (isKilled) continue;

          const token = decrypt(workspace.metaAccessToken!);
          await fetchInsights(workspace.id, workspace.metaAdAccountId!, token);
          await redis.set(`sync:meta:${workspace.id}:lastRun`, new Date().toISOString());
          synced++;
        } catch (err) {
          errored++;
          console.error(`[meta-insights] Error for workspace ${workspace.id}:`, err);
        }

        job.updateProgress(Math.round(((synced + errored) / workspaces.length) * 100));
      }

      return { synced, errored, total: workspaces.length };
    },
    {
      connection,
      concurrency: 2,
      limiter: { max: 5, duration: 60000 },
    }
  );

  worker.on('failed', (job, err) => {
    console.error(`[meta-insights] Job ${job?.id} failed:`, err.message);
  });

  return worker;
}

async function fetchInsights(workspaceId: string, adAccountId: string, accessToken: string) {
  const today = new Date().toISOString().split('T')[0];
  const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().split('T')[0];

  // Fetch ad-level insights for the last 2 days
  const insightsUrl =
    `https://graph.facebook.com/v19.0/${adAccountId}/insights?` +
    `fields=ad_id,ad_name,adset_id,campaign_id,impressions,reach,clicks,spend,` +
    `actions,action_values,ctr,cpc,frequency&` +
    `time_range={"since":"${yesterday}","until":"${today}"}&` +
    `time_increment=1&` +
    `level=ad&` +
    `limit=500&` +
    `access_token=${accessToken}`;

  const response = await fetch(insightsUrl);
  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Meta Insights API error: ${response.status} - ${error}`);
  }

  interface MetaInsight {
    ad_id: string;
    ad_name: string;
    adset_id: string;
    campaign_id: string;
    impressions: string;
    reach: string;
    clicks: string;
    spend: string;
    ctr: string;
    cpc: string;
    frequency: string;
    date_start: string;
    actions?: Array<{ action_type: string; value: string }>;
    action_values?: Array<{ action_type: string; value: string }>;
  }

  const data = (await response.json()) as { data: MetaInsight[] };

  for (const insight of data.data || []) {
    const date = new Date(insight.date_start);
    const conversions = insight.actions
      ?.filter((a) => a.action_type === 'purchase' || a.action_type === 'offsite_conversion.fb_pixel_purchase')
      .reduce((sum, a) => sum + parseInt(a.value, 10), 0) ?? 0;

    const revenue = insight.action_values
      ?.filter((a) => a.action_type === 'purchase' || a.action_type === 'offsite_conversion.fb_pixel_purchase')
      .reduce((sum, a) => sum + parseFloat(a.value), 0) ?? 0;

    const addToCarts = insight.actions
      ?.filter((a) => a.action_type === 'add_to_cart' || a.action_type === 'offsite_conversion.fb_pixel_add_to_cart')
      .reduce((sum, a) => sum + parseInt(a.value, 10), 0) ?? 0;

    const spend = parseFloat(insight.spend || '0');
    const impressions = parseInt(insight.impressions || '0', 10);
    const clicks = parseInt(insight.clicks || '0', 10);

    // Find our ad record by metaId
    const ad = await prisma.ad.findFirst({
      where: { metaId: insight.ad_id, workspaceId },
      select: { id: true, variantId: true },
    });

    // Store metric snapshot
    await prisma.metricSnapshot.upsert({
      where: {
        adId_date_hour: {
          adId: ad?.id || insight.ad_id,
          date,
          hour: 0, // daily aggregates
        },
      },
      create: {
        workspaceId,
        adId: ad?.id || null,
        metaAdId: insight.ad_id,
        metaAdSetId: insight.adset_id,
        metaCampaignId: insight.campaign_id,
        date,
        hour: 0,
        impressions,
        reach: parseInt(insight.reach || '0', 10),
        clicks,
        spend,
        conversions,
        revenue,
        addToCarts,
        frequency: parseFloat(insight.frequency || '0'),
        ctr: parseFloat(insight.ctr || '0'),
        cpc: parseFloat(insight.cpc || '0'),
        roas: spend > 0 ? revenue / spend : null,
      },
      update: {
        impressions,
        reach: parseInt(insight.reach || '0', 10),
        clicks,
        spend,
        conversions,
        revenue,
        addToCarts,
        frequency: parseFloat(insight.frequency || '0'),
        ctr: parseFloat(insight.ctr || '0'),
        cpc: parseFloat(insight.cpc || '0'),
        roas: spend > 0 ? revenue / spend : null,
        fetchedAt: new Date(),
      },
    });

    // Update variant aggregates
    if (ad?.variantId) {
      await prisma.adVariant.update({
        where: { id: ad.variantId },
        data: {
          impressions: { increment: impressions },
          clicks: { increment: clicks },
          conversions: { increment: conversions },
          spend: { increment: spend },
          revenue: { increment: revenue },
        },
      });
    }
  }

  // Fetch audience breakdowns (Task 64)
  await fetchAudienceBreakdowns(workspaceId, adAccountId, accessToken, yesterday, today);

  console.log(`[meta-insights] Fetched ${data.data?.length ?? 0} insights for workspace ${workspaceId}`);
}

async function fetchAudienceBreakdowns(
  workspaceId: string,
  adAccountId: string,
  accessToken: string,
  since: string,
  until: string,
) {
  const breakdownUrl =
    `https://graph.facebook.com/v19.0/${adAccountId}/insights?` +
    `fields=adset_id,impressions,clicks,spend,actions&` +
    `time_range={"since":"${since}","until":"${until}"}&` +
    `breakdowns=age,gender&` +
    `level=adset&` +
    `limit=500&` +
    `access_token=${accessToken}`;

  try {
    const response = await fetch(breakdownUrl);
    if (!response.ok) return;

    interface BreakdownInsight {
      adset_id: string;
      age: string;
      gender: string;
      impressions: string;
      clicks: string;
      spend: string;
      actions?: Array<{ action_type: string; value: string }>;
    }

    const data = (await response.json()) as { data: BreakdownInsight[] };

    // Group by adset
    const byAdSet = new Map<string, Record<string, { impressions: number; clicks: number; spend: number; conversions: number }>>();

    for (const row of data.data || []) {
      const key = `${row.age}_${row.gender}`;
      if (!byAdSet.has(row.adset_id)) byAdSet.set(row.adset_id, {});
      const adSetData = byAdSet.get(row.adset_id)!;

      const conversions = row.actions
        ?.filter((a) => a.action_type === 'purchase')
        .reduce((sum, a) => sum + parseInt(a.value, 10), 0) ?? 0;

      adSetData[key] = {
        impressions: parseInt(row.impressions || '0', 10),
        clicks: parseInt(row.clicks || '0', 10),
        spend: parseFloat(row.spend || '0'),
        conversions,
      };
    }

    // Update ad sets with breakdown data
    for (const [metaAdSetId, breakdown] of byAdSet) {
      const adSet = await prisma.adSet.findFirst({
        where: { metaId: metaAdSetId, workspaceId },
      });

      if (adSet) {
        await prisma.adSet.update({
          where: { id: adSet.id },
          data: { insightsJson: breakdown },
        });
      }
    }
  } catch (err) {
    console.warn(`[meta-insights] Audience breakdown fetch failed:`, err);
  }
}
