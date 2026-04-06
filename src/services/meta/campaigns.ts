/**
 * Meta Campaign Manager - Create/manage campaigns, adsets, ads, and DCO
 */

import { prisma } from '@/lib/db';
import { decrypt } from '@/lib/encryption';
import { MetaAdsClient } from './client';
import type { CampaignStatus, CopyAngle } from '@prisma/client';

// ── Types ───────────────────────────────────────────────────

interface MetaCampaignResponse {
  id: string;
}

interface MetaAdSetResponse {
  id: string;
}

interface MetaAdResponse {
  id: string;
}

interface MetaImageResponse {
  images: Record<string, { hash: string; url: string }>;
}

interface CampaignCreateParams {
  workspaceId: string;
  name: string;
  dailyBudget: number;
  objective?: string;
  status?: 'ACTIVE' | 'PAUSED';
  startDate?: Date;
  endDate?: Date;
}

interface AdSetCreateParams {
  workspaceId: string;
  campaignId: string;
  metaCampaignId: string;
  name: string;
  dailyBudget: number;
  targeting: MetaTargeting;
  optimizationGoal?: string;
  bidStrategy?: string;
  audienceId?: string;
}

interface MetaTargeting {
  geo_locations?: {
    countries?: string[];
    regions?: Array<{ key: string }>;
    cities?: Array<{ key: string; radius: number; distance_unit: string }>;
  };
  age_min?: number;
  age_max?: number;
  genders?: number[]; // 1 = male, 2 = female
  interests?: Array<{ id: string; name: string }>;
  behaviors?: Array<{ id: string; name: string }>;
  custom_audiences?: Array<{ id: string }>;
  excluded_custom_audiences?: Array<{ id: string }>;
  publisher_platforms?: string[];
  facebook_positions?: string[];
  instagram_positions?: string[];
}

interface AdCreateParams {
  workspaceId: string;
  adSetId: string;
  metaAdSetId: string;
  variantId: string;
  name: string;
  headline: string;
  primaryText: string;
  description?: string;
  callToAction: string;
  imageUrl?: string;
  imageHash?: string;
  linkUrl: string;
  pageId: string;
}

interface DCOCampaignParams {
  workspaceId: string;
  productId: string;
  name: string;
  dailyBudget: number;
  targeting: MetaTargeting;
  headlines: string[];
  bodies: string[];
  imageUrls: string[];
  linkUrl: string;
  callToAction?: string;
}

// ── Helper ──────────────────────────────────────────────────

async function getMetaClient(workspaceId: string): Promise<{
  client: MetaAdsClient;
  pageId: string;
  pixelId: string | null;
}> {
  const workspace = await prisma.workspace.findUniqueOrThrow({
    where: { id: workspaceId },
    select: {
      metaAdAccountId: true,
      metaAccessToken: true,
      metaPageId: true,
      metaPixelId: true,
    },
  });

  if (!workspace.metaAdAccountId || !workspace.metaAccessToken) {
    throw new Error(`Workspace ${workspaceId} has no Meta Ads connection configured`);
  }

  const accessToken = decrypt(workspace.metaAccessToken);
  return {
    client: new MetaAdsClient(accessToken, workspace.metaAdAccountId),
    pageId: workspace.metaPageId ?? '',
    pixelId: workspace.metaPixelId ?? null,
  };
}

export class MetaCampaignManager {
  // ── Campaign CRUD ────────────────────────────────────────────

  async createCampaign(params: CampaignCreateParams): Promise<string> {
    const { client } = await getMetaClient(params.workspaceId);
    const adAccountId = client.getAdAccountId();

    const metaResponse = await client.post<MetaCampaignResponse>(
      `${adAccountId}/campaigns`,
      {
        name: params.name,
        objective: params.objective ?? 'OUTCOME_SALES',
        status: params.status ?? 'PAUSED',
        special_ad_categories: [],
        daily_budget: Math.round(params.dailyBudget * 100), // Meta uses cents
        ...(params.startDate && {
          start_time: params.startDate.toISOString(),
        }),
        ...(params.endDate && {
          end_time: params.endDate.toISOString(),
        }),
      }
    );

    // Store in DB
    const campaign = await prisma.campaign.create({
      data: {
        workspaceId: params.workspaceId,
        metaId: metaResponse.id,
        name: params.name,
        objective: params.objective ?? 'OUTCOME_SALES',
        status: (params.status ?? 'PAUSED') === 'ACTIVE' ? 'ACTIVE' : 'DRAFT',
        dailyBudget: params.dailyBudget,
        startDate: params.startDate,
        endDate: params.endDate,
      },
    });

    return campaign.id;
  }

  async pauseCampaign(campaignId: string): Promise<void> {
    const campaign = await prisma.campaign.findUniqueOrThrow({
      where: { id: campaignId },
      select: { metaId: true, workspaceId: true },
    });

    if (!campaign.metaId) throw new Error('Campaign not synced to Meta');

    const { client } = await getMetaClient(campaign.workspaceId);
    await client.post(campaign.metaId, { status: 'PAUSED' });

    await prisma.campaign.update({
      where: { id: campaignId },
      data: { status: 'PAUSED' },
    });
  }

  async activateCampaign(campaignId: string): Promise<void> {
    const campaign = await prisma.campaign.findUniqueOrThrow({
      where: { id: campaignId },
      select: { metaId: true, workspaceId: true },
    });

    if (!campaign.metaId) throw new Error('Campaign not synced to Meta');

    const { client } = await getMetaClient(campaign.workspaceId);
    await client.post(campaign.metaId, { status: 'ACTIVE' });

    await prisma.campaign.update({
      where: { id: campaignId },
      data: { status: 'ACTIVE' },
    });
  }

  // ── Ad Set CRUD ──────────────────────────────────────────────

  async createAdSet(params: AdSetCreateParams): Promise<string> {
    const { client, pixelId } = await getMetaClient(params.workspaceId);
    const adAccountId = client.getAdAccountId();

    const metaResponse = await client.post<MetaAdSetResponse>(
      `${adAccountId}/adsets`,
      {
        campaign_id: params.metaCampaignId,
        name: params.name,
        daily_budget: Math.round(params.dailyBudget * 100),
        targeting: params.targeting,
        optimization_goal: params.optimizationGoal ?? 'OFFSITE_CONVERSIONS',
        billing_event: 'IMPRESSIONS',
        bid_strategy: params.bidStrategy ?? 'LOWEST_COST_WITHOUT_CAP',
        status: 'ACTIVE',
        ...(pixelId && {
          promoted_object: {
            pixel_id: pixelId,
            custom_event_type: 'PURCHASE',
          },
        }),
      }
    );

    const adSet = await prisma.adSet.create({
      data: {
        workspaceId: params.workspaceId,
        campaignId: params.campaignId,
        metaId: metaResponse.id,
        name: params.name,
        dailyBudget: params.dailyBudget,
        targetingJson: params.targeting as object,
        bidStrategy: params.bidStrategy ?? 'LOWEST_COST',
        optimizationGoal: params.optimizationGoal ?? 'OFFSITE_CONVERSIONS',
        audienceId: params.audienceId,
      },
    });

    return adSet.id;
  }

  // ── Ad CRUD ──────────────────────────────────────────────────

  async createAd(params: AdCreateParams): Promise<string> {
    const { client } = await getMetaClient(params.workspaceId);
    const adAccountId = client.getAdAccountId();

    // Build creative
    const creativeResponse = await client.post<{ id: string }>(
      `${adAccountId}/adcreatives`,
      {
        name: `Creative - ${params.name}`,
        object_story_spec: {
          page_id: params.pageId,
          link_data: {
            link: params.linkUrl,
            message: params.primaryText,
            name: params.headline,
            description: params.description ?? '',
            call_to_action: {
              type: params.callToAction,
              value: { link: params.linkUrl },
            },
            ...(params.imageHash && { image_hash: params.imageHash }),
            ...(params.imageUrl &&
              !params.imageHash && { picture: params.imageUrl }),
          },
        },
      }
    );

    // Create ad
    const metaResponse = await client.post<MetaAdResponse>(
      `${adAccountId}/ads`,
      {
        name: params.name,
        adset_id: params.metaAdSetId,
        creative: { creative_id: creativeResponse.id },
        status: 'ACTIVE',
      }
    );

    const ad = await prisma.ad.create({
      data: {
        workspaceId: params.workspaceId,
        adSetId: params.adSetId,
        metaId: metaResponse.id,
        variantId: params.variantId,
        name: params.name,
        status: 'ACTIVE',
      },
    });

    return ad.id;
  }

  // ── Task 28: Dynamic Creative Optimization Campaign ──────────

  async createDCOCampaign(params: DCOCampaignParams): Promise<{
    campaignId: string;
    adSetId: string;
    adId: string;
  }> {
    const { client, pageId, pixelId } = await getMetaClient(params.workspaceId);
    const adAccountId = client.getAdAccountId();

    // 1. Create campaign
    const campaignResponse = await client.post<MetaCampaignResponse>(
      `${adAccountId}/campaigns`,
      {
        name: params.name,
        objective: 'OUTCOME_SALES',
        status: 'PAUSED',
        special_ad_categories: [],
        daily_budget: Math.round(params.dailyBudget * 100),
      }
    );

    const campaign = await prisma.campaign.create({
      data: {
        workspaceId: params.workspaceId,
        metaId: campaignResponse.id,
        name: params.name,
        objective: 'OUTCOME_SALES',
        status: 'DRAFT',
        dailyBudget: params.dailyBudget,
        isDCO: true,
      },
    });

    // 2. Upload images and get hashes
    const imageHashes: string[] = [];
    for (const imageUrl of params.imageUrls) {
      const hash = await this.uploadImageToMeta(params.workspaceId, imageUrl);
      imageHashes.push(hash);
    }

    // 3. Create ad set with DCO enabled
    const adSetResponse = await client.post<MetaAdSetResponse>(
      `${adAccountId}/adsets`,
      {
        campaign_id: campaignResponse.id,
        name: `${params.name} - DCO AdSet`,
        daily_budget: Math.round(params.dailyBudget * 100),
        targeting: params.targeting,
        optimization_goal: 'OFFSITE_CONVERSIONS',
        billing_event: 'IMPRESSIONS',
        bid_strategy: 'LOWEST_COST_WITHOUT_CAP',
        status: 'ACTIVE',
        ...(pixelId && {
          promoted_object: {
            pixel_id: pixelId,
            custom_event_type: 'PURCHASE',
          },
        }),
      }
    );

    const adSet = await prisma.adSet.create({
      data: {
        workspaceId: params.workspaceId,
        campaignId: campaign.id,
        metaId: adSetResponse.id,
        name: `${params.name} - DCO AdSet`,
        dailyBudget: params.dailyBudget,
        targetingJson: params.targeting as object,
      },
    });

    // 4. Create DCO ad creative with multiple headlines/bodies/images
    const assetFeedSpec = {
      bodies: params.bodies.map((text) => ({ text })),
      titles: params.headlines.map((text) => ({ text })),
      images: imageHashes.map((hash) => ({ hash })),
      call_to_action_types: [params.callToAction ?? 'SHOP_NOW'],
      link_urls: [{ website_url: params.linkUrl }],
      ad_formats: ['SINGLE_IMAGE'],
    };

    const creativeResponse = await client.post<{ id: string }>(
      `${adAccountId}/adcreatives`,
      {
        name: `${params.name} - DCO Creative`,
        object_story_spec: {
          page_id: pageId,
          link_data: {
            link: params.linkUrl,
            call_to_action: {
              type: params.callToAction ?? 'SHOP_NOW',
              value: { link: params.linkUrl },
            },
          },
        },
        asset_feed_spec: assetFeedSpec,
      }
    );

    // 5. Create DCO ad — link a variant for the primary product
    // Use the first variant associated with this product, or create placeholder
    let variantId: string;
    const existingVariant = await prisma.adVariant.findFirst({
      where: { workspaceId: params.workspaceId, productId: params.productId },
      select: { id: true },
    });

    if (existingVariant) {
      variantId = existingVariant.id;
    } else {
      // Create a placeholder variant for the DCO campaign
      const variant = await prisma.adVariant.create({
        data: {
          workspaceId: params.workspaceId,
          productId: params.productId,
          headline: params.headlines[0],
          primaryText: params.bodies[0],
          angle: 'BENEFIT_LED' as CopyAngle,
          generationId: `dco-${Date.now()}`,
          status: 'ACTIVE',
        },
      });
      variantId = variant.id;
    }

    const adResponse = await client.post<MetaAdResponse>(
      `${adAccountId}/ads`,
      {
        name: `${params.name} - DCO Ad`,
        adset_id: adSetResponse.id,
        creative: { creative_id: creativeResponse.id },
        status: 'ACTIVE',
      }
    );

    const ad = await prisma.ad.create({
      data: {
        workspaceId: params.workspaceId,
        adSetId: adSet.id,
        metaId: adResponse.id,
        variantId,
        name: `${params.name} - DCO Ad`,
        status: 'ACTIVE',
      },
    });

    return {
      campaignId: campaign.id,
      adSetId: adSet.id,
      adId: ad.id,
    };
  }

  // ── Image Upload ─────────────────────────────────────────────

  async uploadImageToMeta(
    workspaceId: string,
    imageUrl: string
  ): Promise<string> {
    const { client } = await getMetaClient(workspaceId);
    const adAccountId = client.getAdAccountId();

    // Download image to buffer
    const imageResponse = await fetch(imageUrl);
    if (!imageResponse.ok) {
      throw new Error(`Failed to download image from ${imageUrl}`);
    }
    const imageBuffer = Buffer.from(await imageResponse.arrayBuffer());

    // Upload via form data
    const formData = new FormData();
    formData.set(
      'filename',
      new Blob([imageBuffer], { type: 'image/jpeg' }),
      'image.jpg'
    );

    const result = await client.postFormData<MetaImageResponse>(
      `${adAccountId}/adimages`,
      formData
    );

    // Meta returns { images: { "image.jpg": { hash, url } } }
    const imageData = Object.values(result.images ?? result)[0];
    if (!imageData?.hash) {
      throw new Error('Failed to get image hash from Meta upload response');
    }

    return imageData.hash;
  }

  // ── Sync from Meta ───────────────────────────────────────────

  async syncCampaignsFromMeta(workspaceId: string): Promise<{
    campaigns: number;
    adSets: number;
    ads: number;
  }> {
    const { client } = await getMetaClient(workspaceId);
    const adAccountId = client.getAdAccountId();

    let campaignCount = 0;
    let adSetCount = 0;
    let adCount = 0;

    // 1. Fetch all campaigns
    const campaigns = await client.getAllPages<{
      id: string;
      name: string;
      objective: string;
      status: string;
      daily_budget?: string;
      lifetime_budget?: string;
      start_time?: string;
      stop_time?: string;
    }>(`${adAccountId}/campaigns`, {
      fields:
        'id,name,objective,status,daily_budget,lifetime_budget,start_time,stop_time',
      limit: '100',
    });

    for (const metaCampaign of campaigns) {
      const statusMap: Record<string, CampaignStatus> = {
        ACTIVE: 'ACTIVE',
        PAUSED: 'PAUSED',
        DELETED: 'ARCHIVED',
        ARCHIVED: 'ARCHIVED',
      };

      const campaign = await prisma.campaign.upsert({
        where: {
          id: await this.findCampaignByMetaId(workspaceId, metaCampaign.id),
        },
        create: {
          workspaceId,
          metaId: metaCampaign.id,
          name: metaCampaign.name,
          objective: metaCampaign.objective,
          status: statusMap[metaCampaign.status] ?? 'DRAFT',
          dailyBudget: metaCampaign.daily_budget
            ? parseFloat(metaCampaign.daily_budget) / 100
            : 0,
          lifetimeBudget: metaCampaign.lifetime_budget
            ? parseFloat(metaCampaign.lifetime_budget) / 100
            : null,
          startDate: metaCampaign.start_time
            ? new Date(metaCampaign.start_time)
            : null,
          endDate: metaCampaign.stop_time
            ? new Date(metaCampaign.stop_time)
            : null,
        },
        update: {
          name: metaCampaign.name,
          objective: metaCampaign.objective,
          status: statusMap[metaCampaign.status] ?? 'DRAFT',
          dailyBudget: metaCampaign.daily_budget
            ? parseFloat(metaCampaign.daily_budget) / 100
            : undefined,
        },
      });
      campaignCount++;

      // 2. Fetch adsets per campaign
      const adSets = await client.getAllPages<{
        id: string;
        name: string;
        daily_budget?: string;
        targeting: object;
        optimization_goal: string;
        bid_strategy: string;
        status: string;
      }>(`${metaCampaign.id}/adsets`, {
        fields:
          'id,name,daily_budget,targeting,optimization_goal,bid_strategy,status',
        limit: '100',
      });

      for (const metaAdSet of adSets) {
        const adSet = await prisma.adSet.upsert({
          where: {
            id: await this.findAdSetByMetaId(workspaceId, metaAdSet.id),
          },
          create: {
            workspaceId,
            campaignId: campaign.id,
            metaId: metaAdSet.id,
            name: metaAdSet.name,
            dailyBudget: metaAdSet.daily_budget
              ? parseFloat(metaAdSet.daily_budget) / 100
              : 0,
            targetingJson: metaAdSet.targeting ?? {},
            optimizationGoal: metaAdSet.optimization_goal,
            bidStrategy: metaAdSet.bid_strategy,
            status: metaAdSet.status,
          },
          update: {
            name: metaAdSet.name,
            dailyBudget: metaAdSet.daily_budget
              ? parseFloat(metaAdSet.daily_budget) / 100
              : undefined,
            targetingJson: metaAdSet.targeting ?? undefined,
            status: metaAdSet.status,
          },
        });
        adSetCount++;

        // 3. Fetch ads per adset
        const ads = await client.getAllPages<{
          id: string;
          name: string;
          status: string;
          creative: { id: string };
        }>(`${metaAdSet.id}/ads`, {
          fields: 'id,name,status,creative{id}',
          limit: '100',
        });

        for (const metaAd of ads) {
          // Try to find existing ad by metaId
          const existingAd = await prisma.ad.findFirst({
            where: { metaId: metaAd.id, workspaceId },
          });

          if (existingAd) {
            await prisma.ad.update({
              where: { id: existingAd.id },
              data: {
                name: metaAd.name,
                status: metaAd.status,
              },
            });
          }
          // New ads from Meta without a local variant are skipped
          // (they were created outside ADLOOP)
          adCount++;
        }
      }
    }

    return { campaigns: campaignCount, adSets: adSetCount, ads: adCount };
  }

  // ── Private helpers ──────────────────────────────────────────

  private async findCampaignByMetaId(
    workspaceId: string,
    metaId: string
  ): Promise<string> {
    const existing = await prisma.campaign.findFirst({
      where: { workspaceId, metaId },
      select: { id: true },
    });
    // Return existing ID or a placeholder that will trigger create path
    return existing?.id ?? `new-${metaId}`;
  }

  private async findAdSetByMetaId(
    workspaceId: string,
    metaId: string
  ): Promise<string> {
    const existing = await prisma.adSet.findFirst({
      where: { workspaceId, metaId },
      select: { id: true },
    });
    return existing?.id ?? `new-${metaId}`;
  }
}
