import { PrismaClient } from '@adpilot/db';
import { AIClient } from './client';
import { SYSTEM_PROMPT, STRATEGY_TOOL, buildStrategyPrompt } from './prompts';
import type { CreativeStrategy } from '@adpilot/types';

export class CreativeStrategyEngine {
  constructor(
    private prisma: PrismaClient,
    private ai: AIClient,
  ) {}

  async proposeStrategy(storeId: string): Promise<CreativeStrategy[]> {
    // Get products with their performance data
    const products = await this.prisma.product.findMany({
      where: {
        storeId,
        status: 'active',
        inventoryCount: { gt: 0 },
      },
      include: {
        adVariations: {
          where: { status: { in: ['ACTIVE', 'PAUSED', 'EXHAUSTED'] } },
          select: {
            angle: true,
            tone: true,
            score: true,
            impressions: true,
            clicks: true,
            conversions: true,
            spend: true,
            revenue: true,
          },
        },
      },
      orderBy: { price: 'desc' },
      take: 20,
    });

    const productData = products.map(p => {
      const totalSpend = p.adVariations.reduce((s, v) => s + Number(v.spend), 0);
      const totalRevenue = p.adVariations.reduce((s, v) => s + Number(v.revenue), 0);
      const totalConversions = p.adVariations.reduce((s, v) => s + v.conversions, 0);
      const totalImpressions = p.adVariations.reduce((s, v) => s + v.impressions, 0);

      let performanceSummary: string | undefined;
      if (p.adVariations.length > 0) {
        performanceSummary = [
          `${p.adVariations.length} variations tested`,
          `${totalImpressions} impressions`,
          `${totalConversions} conversions`,
          totalSpend > 0 ? `ROAS: ${(totalRevenue / totalSpend).toFixed(2)}x` : null,
          `Best angles: ${this.topByScore(p.adVariations, 'angle')}`,
          `Best tones: ${this.topByScore(p.adVariations, 'tone')}`,
        ].filter(Boolean).join(', ');
      }

      return {
        id: p.id,
        title: p.title,
        price: Number(p.price),
        productType: p.productType,
        tags: p.tags,
        performanceSummary,
      };
    });

    const prompt = buildStrategyPrompt(productData);

    const result = await this.ai.generate<{ strategies: CreativeStrategy[] }>(
      SYSTEM_PROMPT,
      prompt,
      [STRATEGY_TOOL as any],
    );

    // Log the strategy proposal
    await this.prisma.activityLog.create({
      data: {
        storeId,
        actor: 'agent',
        action: 'STRATEGY_PROPOSED',
        severity: 'INFO',
        details: {
          productsAnalyzed: products.length,
          strategiesProposed: result.strategies.length,
        },
      },
    });

    return result.strategies;
  }

  private topByScore(
    variations: { angle: string | null; tone: string | null; score: number | null }[],
    field: 'angle' | 'tone',
  ): string {
    const scores = new Map<string, { total: number; count: number }>();

    for (const v of variations) {
      const key = v[field];
      if (!key || v.score == null) continue;
      const existing = scores.get(key) || { total: 0, count: 0 };
      existing.total += v.score;
      existing.count++;
      scores.set(key, existing);
    }

    return Array.from(scores.entries())
      .map(([key, { total, count }]) => ({ key, avg: total / count }))
      .sort((a, b) => b.avg - a.avg)
      .slice(0, 3)
      .map(x => x.key)
      .join(', ') || 'N/A';
  }
}
