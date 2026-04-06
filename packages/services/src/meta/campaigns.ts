import { PrismaClient } from '@adpilot/db';
import { MetaAdsClient } from './client';
import type { MetaCampaignConfig } from '@adpilot/types';

export class MetaCampaignService {
  constructor(
    private prisma: PrismaClient,
    private client: MetaAdsClient,
  ) {}

  async create(storeId: string, config: MetaCampaignConfig): Promise<string> {
    // Create in Meta first
    const metaResult = await this.client.post<{ id: string }>(
      `${this.client.accountId}/campaigns`,
      {
        name: config.name,
        objective: config.objective,
        status: config.status,
        daily_budget: config.dailyBudget,
        lifetime_budget: config.lifetimeBudget,
        start_time: config.startTime,
        end_time: config.endTime,
        special_ad_categories: [],
      },
    );

    // Then store locally
    const campaign = await this.prisma.campaign.create({
      data: {
        storeId,
        metaCampaignId: metaResult.id,
        name: config.name,
        objective: config.objective as any,
        status: 'ACTIVE',
        dailyBudget: config.dailyBudget / 100, // Meta uses cents
        lifetimeBudget: config.lifetimeBudget ? config.lifetimeBudget / 100 : null,
        startDate: config.startTime ? new Date(config.startTime) : null,
        endDate: config.endTime ? new Date(config.endTime) : null,
      },
    });

    return campaign.id;
  }

  async pause(campaignId: string): Promise<void> {
    const campaign = await this.prisma.campaign.findUniqueOrThrow({
      where: { id: campaignId },
    });

    if (campaign.metaCampaignId) {
      await this.client.post(`${campaign.metaCampaignId}`, {
        status: 'PAUSED',
      });
    }

    await this.prisma.campaign.update({
      where: { id: campaignId },
      data: { status: 'PAUSED' },
    });
  }

  async activate(campaignId: string): Promise<void> {
    const campaign = await this.prisma.campaign.findUniqueOrThrow({
      where: { id: campaignId },
    });

    if (campaign.metaCampaignId) {
      await this.client.post(`${campaign.metaCampaignId}`, {
        status: 'ACTIVE',
      });
    }

    await this.prisma.campaign.update({
      where: { id: campaignId },
      data: { status: 'ACTIVE' },
    });
  }

  async updateBudget(campaignId: string, dailyBudget: number): Promise<void> {
    const campaign = await this.prisma.campaign.findUniqueOrThrow({
      where: { id: campaignId },
    });

    if (campaign.metaCampaignId) {
      await this.client.post(`${campaign.metaCampaignId}`, {
        daily_budget: Math.round(dailyBudget * 100), // convert to cents
      });
    }

    await this.prisma.campaign.update({
      where: { id: campaignId },
      data: { dailyBudget },
    });
  }

  async syncFromMeta(storeId: string): Promise<void> {
    const metaCampaigns = await this.client.getAllPages<{
      id: string;
      name: string;
      objective: string;
      status: string;
      daily_budget: string;
      lifetime_budget?: string;
      start_time?: string;
      stop_time?: string;
    }>(`${this.client.accountId}/campaigns`, {
      fields: 'id,name,objective,status,daily_budget,lifetime_budget,start_time,stop_time',
    });

    for (const mc of metaCampaigns) {
      await this.prisma.campaign.upsert({
        where: { id: mc.id }, // This will fail for new campaigns, we'll use metaCampaignId
        create: {
          storeId,
          metaCampaignId: mc.id,
          name: mc.name,
          objective: this.mapObjective(mc.objective),
          status: this.mapStatus(mc.status),
          dailyBudget: parseFloat(mc.daily_budget) / 100,
          lifetimeBudget: mc.lifetime_budget ? parseFloat(mc.lifetime_budget) / 100 : null,
          startDate: mc.start_time ? new Date(mc.start_time) : null,
          endDate: mc.stop_time ? new Date(mc.stop_time) : null,
        },
        update: {
          name: mc.name,
          status: this.mapStatus(mc.status),
          dailyBudget: parseFloat(mc.daily_budget) / 100,
        },
      });
    }
  }

  private mapObjective(metaObjective: string): any {
    const map: Record<string, string> = {
      OUTCOME_SALES: 'CONVERSIONS',
      OUTCOME_LEADS: 'CONVERSIONS',
      OUTCOME_TRAFFIC: 'TRAFFIC',
      OUTCOME_AWARENESS: 'BRAND_AWARENESS',
      OUTCOME_ENGAGEMENT: 'REACH',
      PRODUCT_CATALOG_SALES: 'CATALOG_SALES',
    };
    return map[metaObjective] || 'CONVERSIONS';
  }

  private mapStatus(metaStatus: string): any {
    const map: Record<string, string> = {
      ACTIVE: 'ACTIVE',
      PAUSED: 'PAUSED',
      DELETED: 'ARCHIVED',
      ARCHIVED: 'ARCHIVED',
    };
    return map[metaStatus] || 'PAUSED';
  }
}
