import { PrismaClient, Prisma } from '@adpilot/db';
import { AIClient } from './client';
import {
  SYSTEM_PROMPT,
  VARIATION_GENERATION_TOOL,
  buildVariationPrompt,
} from './prompts';
import type { GeneratedAdVariation } from '@adpilot/types';
import { randomUUID } from 'crypto';

export class AdCopyGenerator {
  constructor(
    private prisma: PrismaClient,
    private ai: AIClient,
  ) {}

  async generateForProduct(
    productId: string,
    options: {
      count?: number;
      angles?: string[];
      tones?: string[];
    } = {},
  ): Promise<{ generationId: string; count: number }> {
    const product = await this.prisma.product.findUniqueOrThrow({
      where: { id: productId },
      include: {
        adVariations: {
          where: { status: { in: ['ACTIVE', 'PAUSED'] } },
          orderBy: { score: 'desc' },
          take: 10,
          select: { headline: true, angle: true, tone: true, score: true, roas: true },
        },
      },
    });

    // Get agent config for defaults
    const agentConfig = await this.prisma.agentConfig.findFirst({
      where: { storeId: product.storeId },
    });

    const count = options.count || agentConfig?.variationsPerProduct || 10;
    const angles = options.angles || (agentConfig?.activeAngles as string[]) || [
      'benefit', 'price', 'social_proof', 'urgency', 'scarcity', 'lifestyle',
    ];
    const tones = options.tones || (agentConfig?.activeTones as string[]) || [
      'professional', 'casual', 'luxury', 'playful', 'direct',
    ];

    // Build past performance context
    let pastPerformance: string | undefined;
    if (product.adVariations.length > 0) {
      pastPerformance = product.adVariations
        .map(v => `"${v.headline}" (${v.angle}/${v.tone}) - Score: ${v.score?.toFixed(2) ?? 'N/A'}, ROAS: ${(v as any).roas?.toFixed(2) ?? 'N/A'}`)
        .join('\n');
    }

    const prompt = buildVariationPrompt(
      {
        title: product.title,
        description: product.description,
        price: Number(product.price),
        compareAtPrice: product.compareAtPrice ? Number(product.compareAtPrice) : null,
        tags: product.tags,
        productType: product.productType,
        vendor: product.vendor,
      },
      count,
      angles,
      tones,
      pastPerformance,
    );

    const result = await this.ai.generate<{ variations: GeneratedAdVariation[] }>(
      SYSTEM_PROMPT,
      prompt,
      [VARIATION_GENERATION_TOOL as any],
    );

    const generationId = randomUUID();

    // Store all variations
    const createData: Prisma.AdVariationCreateManyInput[] = result.variations.map(v => ({
      productId,
      headline: v.headline.slice(0, 255),
      primaryText: v.primaryText,
      description: v.description || null,
      callToAction: this.mapCta(v.callToAction),
      imageUrl: product.imageUrls[0] || null,
      angle: v.angle,
      tone: v.tone,
      generationId,
      score: v.estimatedAppeal / 10, // normalize to 0-1
      status: 'PENDING',
    }));

    await this.prisma.adVariation.createMany({ data: createData });

    // Log the generation
    await this.prisma.activityLog.create({
      data: {
        storeId: product.storeId,
        actor: 'agent',
        action: 'AD_VARIATIONS_GENERATED',
        severity: 'INFO',
        entityType: 'Product',
        entityId: productId,
        details: {
          generationId,
          count: result.variations.length,
          angles: [...new Set(result.variations.map(v => v.angle))],
          tones: [...new Set(result.variations.map(v => v.tone))],
        },
      },
    });

    return { generationId, count: result.variations.length };
  }

  async generateBatch(
    storeId: string,
    options: {
      maxProducts?: number;
      variationsPerProduct?: number;
    } = {},
  ): Promise<{ generationId: string; totalGenerated: number; products: number }> {
    const maxProducts = options.maxProducts || 10;
    const agentConfig = await this.prisma.agentConfig.findFirst({
      where: { storeId },
    });
    const maxVariations = agentConfig?.maxVariationsPerBatch || 50;

    // Select products to generate for - prioritize by revenue potential
    const products = await this.prisma.product.findMany({
      where: {
        storeId,
        status: 'active',
        inventoryCount: { gt: 0 },
      },
      orderBy: [{ price: 'desc' }],
      take: maxProducts,
      select: { id: true },
    });

    const generationId = randomUUID();
    let totalGenerated = 0;
    const variationsPerProduct = Math.min(
      options.variationsPerProduct || agentConfig?.variationsPerProduct || 10,
      Math.floor(maxVariations / products.length),
    );

    for (const product of products) {
      if (totalGenerated >= maxVariations) break;

      try {
        const result = await this.generateForProduct(product.id, {
          count: variationsPerProduct,
        });
        totalGenerated += result.count;
      } catch (err) {
        console.error(`Failed to generate for product ${product.id}:`, err);
      }
    }

    return { generationId, totalGenerated, products: products.length };
  }

  private mapCta(cta: string): any {
    const valid = ['SHOP_NOW', 'LEARN_MORE', 'GET_OFFER', 'BUY_NOW', 'ORDER_NOW', 'ADD_TO_CART', 'SIGN_UP', 'CONTACT_US'];
    return valid.includes(cta) ? cta : 'SHOP_NOW';
  }
}
