import { PrismaClient } from '@adpilot/db';
import { MetaAdsClient } from './client';

interface MetaInsightRow {
  ad_id: string;
  date_start: string;
  impressions: string;
  reach: string;
  clicks: string;
  spend: string;
  actions?: { action_type: string; value: string }[];
  cost_per_action_type?: { action_type: string; value: string }[];
  ctr: string;
  cpc: string;
  frequency: string;
}

export class MetaInsightsService {
  constructor(
    private prisma: PrismaClient,
    private client: MetaAdsClient,
  ) {}

  async fetchAndStore(storeId: string, dateRange: { since: string; until: string }): Promise<number> {
    // Get all ads for this store that have a Meta ID
    const ads = await this.prisma.ad.findMany({
      where: {
        adSet: { campaign: { storeId } },
        metaAdId: { not: null },
      },
      select: { id: true, metaAdId: true },
    });

    if (ads.length === 0) return 0;

    // Fetch insights at ad level
    const insights = await this.client.getAllPages<MetaInsightRow>(
      `${this.client.accountId}/insights`,
      {
        level: 'ad',
        fields: 'ad_id,impressions,reach,clicks,spend,actions,cost_per_action_type,ctr,cpc,frequency',
        time_range: JSON.stringify({ since: dateRange.since, until: dateRange.until }),
        time_increment: '1',
        limit: '500',
      },
    );

    // Map meta ad IDs to local IDs
    const adIdMap = new Map(ads.map(a => [a.metaAdId, a.id]));
    let stored = 0;

    for (const row of insights) {
      const localAdId = adIdMap.get(row.ad_id);
      if (!localAdId) continue;

      const conversions = this.extractActionValue(row.actions, [
        'offsite_conversion.fb_pixel_purchase',
        'purchase',
        'omni_purchase',
      ]);

      const addToCarts = this.extractActionValue(row.actions, [
        'offsite_conversion.fb_pixel_add_to_cart',
        'add_to_cart',
      ]);

      const purchases = this.extractActionValue(row.actions, [
        'offsite_conversion.fb_pixel_purchase',
        'purchase',
      ]);

      const spend = parseFloat(row.spend);
      const revenue = this.extractActionValue(row.actions, [
        'offsite_conversion.fb_pixel_purchase',
      ]) * (spend > 0 ? spend : 1); // Approximate; actual revenue comes from Shopify

      const impressions = parseInt(row.impressions);
      const clicks = parseInt(row.clicks);

      await this.prisma.adMetricSnapshot.upsert({
        where: {
          adId_date_hour: {
            adId: localAdId,
            date: new Date(row.date_start),
            hour: 0,
          },
        },
        create: {
          adId: localAdId,
          date: new Date(row.date_start),
          hour: 0,
          impressions,
          reach: parseInt(row.reach),
          clicks,
          spend,
          conversions,
          revenue,
          addToCarts,
          purchases,
          ctr: clicks > 0 && impressions > 0 ? clicks / impressions : null,
          cpc: clicks > 0 ? spend / clicks : null,
          cpa: conversions > 0 ? spend / conversions : null,
          roas: spend > 0 && revenue > 0 ? revenue / spend : null,
          frequency: parseFloat(row.frequency) || null,
        },
        update: {
          impressions,
          reach: parseInt(row.reach),
          clicks,
          spend,
          conversions,
          revenue,
          addToCarts,
          purchases,
          ctr: clicks > 0 && impressions > 0 ? clicks / impressions : null,
          cpc: clicks > 0 ? spend / clicks : null,
          cpa: conversions > 0 ? spend / conversions : null,
          roas: spend > 0 && revenue > 0 ? revenue / spend : null,
          frequency: parseFloat(row.frequency) || null,
          fetchedAt: new Date(),
        },
      });

      // Also update the variation's aggregate metrics
      const ad = await this.prisma.ad.findUnique({
        where: { id: localAdId },
        select: { variationId: true },
      });

      if (ad) {
        await this.updateVariationAggregates(ad.variationId);
      }

      stored++;
    }

    return stored;
  }

  private extractActionValue(actions: { action_type: string; value: string }[] | undefined, types: string[]): number {
    if (!actions) return 0;
    for (const type of types) {
      const action = actions.find(a => a.action_type === type);
      if (action) return parseInt(action.value);
    }
    return 0;
  }

  private async updateVariationAggregates(variationId: string): Promise<void> {
    const metrics = await this.prisma.adMetricSnapshot.aggregate({
      where: { ad: { variationId } },
      _sum: {
        impressions: true,
        clicks: true,
        conversions: true,
        spend: true,
        revenue: true,
      },
    });

    await this.prisma.adVariation.update({
      where: { id: variationId },
      data: {
        impressions: metrics._sum.impressions || 0,
        clicks: metrics._sum.clicks || 0,
        conversions: metrics._sum.conversions || 0,
        spend: metrics._sum.spend || 0,
        revenue: metrics._sum.revenue || 0,
      },
    });
  }
}
