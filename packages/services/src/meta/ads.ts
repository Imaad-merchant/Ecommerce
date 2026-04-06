import { PrismaClient } from '@adpilot/db';
import { MetaAdsClient } from './client';
import type { MetaAdCreativeConfig } from '@adpilot/types';

export class MetaAdService {
  constructor(
    private prisma: PrismaClient,
    private client: MetaAdsClient,
  ) {}

  async createFromVariation(
    adSetId: string,
    variationId: string,
    creative: MetaAdCreativeConfig,
  ): Promise<string> {
    const adSet = await this.prisma.adSet.findUniqueOrThrow({
      where: { id: adSetId },
      include: { campaign: true },
    });

    const variation = await this.prisma.adVariation.findUniqueOrThrow({
      where: { id: variationId },
    });

    // Create ad creative in Meta
    const creativeResult = await this.client.post<{ id: string }>(
      `${this.client.accountId}/adcreatives`,
      {
        name: `${variation.headline} - Creative`,
        object_story_spec: {
          page_id: creative.pageId,
          link_data: {
            message: creative.primaryText,
            link: creative.linkUrl,
            name: creative.headline,
            description: creative.description,
            call_to_action: {
              type: creative.callToAction,
              value: { link: creative.linkUrl },
            },
            image_hash: creative.imageHash,
          },
        },
      },
    );

    // Create the ad
    const adResult = await this.client.post<{ id: string }>(
      `${this.client.accountId}/ads`,
      {
        name: variation.headline,
        adset_id: adSet.metaAdSetId,
        creative: { creative_id: creativeResult.id },
        status: 'ACTIVE',
      },
    );

    // Store locally
    const ad = await this.prisma.ad.create({
      data: {
        adSetId,
        metaAdId: adResult.id,
        variationId,
        name: variation.headline,
        status: 'ACTIVE',
      },
    });

    // Update variation status
    await this.prisma.adVariation.update({
      where: { id: variationId },
      data: { status: 'ACTIVE' },
    });

    return ad.id;
  }

  async uploadImage(imageUrl: string): Promise<string> {
    const result = await this.client.post<{ images: Record<string, { hash: string }> }>(
      `${this.client.accountId}/adimages`,
      { url: imageUrl },
    );

    const hashes = Object.values(result.images || result);
    return (hashes[0] as any)?.hash || '';
  }

  async pause(adId: string): Promise<void> {
    const ad = await this.prisma.ad.findUniqueOrThrow({ where: { id: adId } });

    if (ad.metaAdId) {
      await this.client.post(`${ad.metaAdId}`, { status: 'PAUSED' });
    }

    await this.prisma.ad.update({
      where: { id: adId },
      data: { status: 'PAUSED' },
    });
  }

  async activate(adId: string): Promise<void> {
    const ad = await this.prisma.ad.findUniqueOrThrow({ where: { id: adId } });

    if (ad.metaAdId) {
      await this.client.post(`${ad.metaAdId}`, { status: 'ACTIVE' });
    }

    await this.prisma.ad.update({
      where: { id: adId },
      data: { status: 'ACTIVE' },
    });
  }
}
