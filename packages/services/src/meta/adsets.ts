import { PrismaClient } from '@adpilot/db';
import { MetaAdsClient } from './client';
import type { MetaAdSetConfig } from '@adpilot/types';

export class MetaAdSetService {
  constructor(
    private prisma: PrismaClient,
    private client: MetaAdsClient,
  ) {}

  async create(campaignId: string, config: MetaAdSetConfig): Promise<string> {
    const campaign = await this.prisma.campaign.findUniqueOrThrow({
      where: { id: campaignId },
    });

    const metaResult = await this.client.post<{ id: string }>(
      `${this.client.accountId}/adsets`,
      {
        campaign_id: campaign.metaCampaignId,
        name: config.name,
        daily_budget: config.dailyBudget,
        targeting: config.targeting,
        optimization_goal: config.optimizationGoal,
        bid_strategy: config.bidStrategy,
        billing_event: 'IMPRESSIONS',
        status: config.status,
      },
    );

    const adSet = await this.prisma.adSet.create({
      data: {
        campaignId,
        metaAdSetId: metaResult.id,
        name: config.name,
        dailyBudget: config.dailyBudget / 100,
        targetingJson: config.targeting as any,
        bidStrategy: config.bidStrategy,
        optimizationGoal: config.optimizationGoal,
        status: config.status,
      },
    });

    return adSet.id;
  }

  async updateBudget(adSetId: string, dailyBudget: number): Promise<void> {
    const adSet = await this.prisma.adSet.findUniqueOrThrow({
      where: { id: adSetId },
    });

    if (adSet.metaAdSetId) {
      await this.client.post(`${adSet.metaAdSetId}`, {
        daily_budget: Math.round(dailyBudget * 100),
      });
    }

    await this.prisma.adSet.update({
      where: { id: adSetId },
      data: { dailyBudget },
    });
  }

  async pause(adSetId: string): Promise<void> {
    const adSet = await this.prisma.adSet.findUniqueOrThrow({
      where: { id: adSetId },
    });

    if (adSet.metaAdSetId) {
      await this.client.post(`${adSet.metaAdSetId}`, { status: 'PAUSED' });
    }

    await this.prisma.adSet.update({
      where: { id: adSetId },
      data: { status: 'PAUSED' },
    });
  }

  async activate(adSetId: string): Promise<void> {
    const adSet = await this.prisma.adSet.findUniqueOrThrow({
      where: { id: adSetId },
    });

    if (adSet.metaAdSetId) {
      await this.client.post(`${adSet.metaAdSetId}`, { status: 'ACTIVE' });
    }

    await this.prisma.adSet.update({
      where: { id: adSetId },
      data: { status: 'ACTIVE' },
    });
  }
}
