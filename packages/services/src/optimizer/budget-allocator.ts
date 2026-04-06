import { PrismaClient } from '@adpilot/db';
import { ScoringEngine } from './scoring';
import type { BudgetAllocationProposal, OptimizationResult } from '@adpilot/types';

export class BudgetAllocator {
  private scoringEngine: ScoringEngine;

  constructor(
    private prisma: PrismaClient,
    scoringWeights?: Record<string, number>,
  ) {
    this.scoringEngine = new ScoringEngine(scoringWeights as any);
  }

  async optimize(storeId: string): Promise<OptimizationResult> {
    const store = await this.prisma.store.findUniqueOrThrow({
      where: { id: storeId },
      include: { guardrail: true },
    });

    if (store.agentPaused) {
      return this.emptyResult(storeId, 'Agent is paused');
    }

    const guardrail = store.guardrail;
    if (!guardrail) {
      return this.emptyResult(storeId, 'No guardrails configured');
    }

    // Get all active ad sets with their ads and metrics
    const lookbackDate = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000); // 7 days

    const adSets = await this.prisma.adSet.findMany({
      where: {
        campaign: { storeId, status: 'ACTIVE' },
        status: 'ACTIVE',
      },
      include: {
        ads: {
          where: { status: 'ACTIVE' },
          include: {
            metrics: {
              where: { date: { gte: lookbackDate } },
            },
            variation: true,
          },
        },
        campaign: true,
      },
    });

    if (adSets.length === 0) {
      return this.emptyResult(storeId, 'No active ad sets');
    }

    // Compute per-ad-set aggregated metrics
    const adSetMetrics = adSets.map(adSet => {
      const allMetrics = adSet.ads.flatMap(ad =>
        ad.metrics.map(m => ({
          adId: ad.id,
          adSetId: adSet.id,
          impressions: m.impressions,
          clicks: m.clicks,
          conversions: m.conversions,
          spend: Number(m.spend),
          revenue: Number(m.revenue),
          daysActive: Math.ceil(
            (Date.now() - ad.createdAt.getTime()) / (24 * 60 * 60 * 1000)
          ),
        }))
      );

      const aggregated = {
        adSetId: adSet.id,
        adSetName: adSet.name,
        currentBudget: Number(adSet.dailyBudget),
        impressions: allMetrics.reduce((s, m) => s + m.impressions, 0),
        clicks: allMetrics.reduce((s, m) => s + m.clicks, 0),
        conversions: allMetrics.reduce((s, m) => s + m.conversions, 0),
        spend: allMetrics.reduce((s, m) => s + m.spend, 0),
        revenue: allMetrics.reduce((s, m) => s + m.revenue, 0),
        adsCount: adSet.ads.length,
      };

      // Score all ads in this ad set
      const scores = this.scoringEngine.scoreAll(allMetrics);
      const avgScore = scores.length > 0
        ? scores.reduce((s, a) => s + a.compositeScore, 0) / scores.length
        : 0;

      return { ...aggregated, scores, avgScore };
    });

    // Compute total budget pool
    const totalBudget = adSetMetrics.reduce((s, a) => s + a.currentBudget, 0);

    // Score-based proportional allocation
    const totalScore = adSetMetrics.reduce((s, a) => s + Math.max(0.01, a.avgScore), 0);

    const proposals: BudgetAllocationProposal[] = adSetMetrics.map(adSet => {
      const scoreShare = Math.max(0.01, adSet.avgScore) / totalScore;
      let proposedBudget = totalBudget * scoreShare;

      // Apply guardrail constraints
      proposedBudget = Math.max(Number(guardrail.minBudgetPerAdSet), proposedBudget);
      proposedBudget = Math.min(Number(guardrail.maxBudgetPerAdSet), proposedBudget);

      // Limit shift percentage
      const maxShift = adSet.currentBudget * (guardrail.maxBudgetShiftPct / 100);
      const shift = proposedBudget - adSet.currentBudget;
      if (Math.abs(shift) > maxShift) {
        proposedBudget = adSet.currentBudget + Math.sign(shift) * maxShift;
      }

      const changePct = adSet.currentBudget > 0
        ? ((proposedBudget - adSet.currentBudget) / adSet.currentBudget) * 100
        : 0;

      const roas = adSet.spend > 0 ? adSet.revenue / adSet.spend : null;
      const cpa = adSet.conversions > 0 ? adSet.spend / adSet.conversions : null;
      const ctr = adSet.impressions > 0 ? adSet.clicks / adSet.impressions : null;

      return {
        adSetId: adSet.adSetId,
        adSetName: adSet.adSetName,
        currentBudget: adSet.currentBudget,
        proposedBudget: Math.round(proposedBudget * 100) / 100,
        changePct: Math.round(changePct * 10) / 10,
        reason: this.generateReason(adSet, roas, cpa, changePct),
        score: adSet.avgScore,
        metrics: {
          roas,
          cpa,
          ctr,
          impressions: adSet.impressions,
          conversions: adSet.conversions,
          spend: adSet.spend,
          revenue: adSet.revenue,
        },
      };
    });

    // Apply proposals
    const applied: BudgetAllocationProposal[] = [];
    const blocked: { proposal: BudgetAllocationProposal; reason: string }[] = [];
    const pendingApproval: BudgetAllocationProposal[] = [];

    // Check total daily spend cap
    const proposedTotalSpend = proposals.reduce((s, p) => s + p.proposedBudget, 0);
    const maxDailySpend = Number(guardrail.maxDailySpend);

    for (const proposal of proposals) {
      // Skip if no meaningful change
      if (Math.abs(proposal.changePct) < 1) continue;

      // Check if needs human approval
      if (guardrail.requireApprovalAbove && proposal.proposedBudget > Number(guardrail.requireApprovalAbove)) {
        pendingApproval.push(proposal);
        continue;
      }

      // Check total spend cap
      if (proposedTotalSpend > maxDailySpend) {
        blocked.push({
          proposal,
          reason: `Total spend ($${proposedTotalSpend.toFixed(2)}) exceeds daily cap ($${maxDailySpend.toFixed(2)})`,
        });
        continue;
      }

      // Check minimum data requirement
      const adSetData = adSetMetrics.find(a => a.adSetId === proposal.adSetId);
      if (adSetData && adSetData.impressions < guardrail.minDataPointsForOptim) {
        blocked.push({
          proposal,
          reason: `Insufficient data (${adSetData.impressions} impressions < ${guardrail.minDataPointsForOptim} minimum)`,
        });
        continue;
      }

      // Apply the budget change
      await this.prisma.adSet.update({
        where: { id: proposal.adSetId },
        data: { dailyBudget: proposal.proposedBudget },
      });

      applied.push(proposal);

      // Log the change
      await this.prisma.activityLog.create({
        data: {
          storeId,
          actor: 'optimizer',
          action: 'BUDGET_REALLOCATED',
          severity: 'INFO',
          entityType: 'AdSet',
          entityId: proposal.adSetId,
          details: {
            from: proposal.currentBudget,
            to: proposal.proposedBudget,
            changePct: proposal.changePct,
            reason: proposal.reason,
            score: proposal.score,
            metrics: proposal.metrics,
          },
        },
      });
    }

    return {
      storeId,
      timestamp: new Date().toISOString(),
      proposals,
      applied,
      blocked,
      pendingApproval,
      totalBudgetBefore: totalBudget,
      totalBudgetAfter: proposals.reduce((s, p) => s + p.proposedBudget, 0),
    };
  }

  private generateReason(
    adSet: { avgScore: number; conversions: number; impressions: number },
    roas: number | null,
    cpa: number | null,
    changePct: number,
  ): string {
    const direction = changePct > 0 ? 'Increasing' : 'Decreasing';

    if (roas !== null && roas > 3) return `${direction}: Strong ROAS (${roas.toFixed(1)}x) with score ${adSet.avgScore.toFixed(2)}`;
    if (roas !== null && roas > 1.5) return `${direction}: Positive ROAS (${roas.toFixed(1)}x)`;
    if (roas !== null && roas < 1) return `${direction}: Below-breakeven ROAS (${roas.toFixed(1)}x)`;
    if (adSet.impressions < 100) return `${direction}: Exploration phase (limited data)`;
    if (adSet.conversions === 0) return `${direction}: Zero conversions, reallocating budget`;
    return `${direction}: Score-based rebalancing (${adSet.avgScore.toFixed(2)})`;
  }

  private emptyResult(storeId: string, reason: string): OptimizationResult {
    return {
      storeId,
      timestamp: new Date().toISOString(),
      proposals: [],
      applied: [],
      blocked: [{ proposal: {} as any, reason }],
      pendingApproval: [],
      totalBudgetBefore: 0,
      totalBudgetAfter: 0,
    };
  }
}
