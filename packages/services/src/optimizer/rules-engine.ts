import { PrismaClient } from '@adpilot/db';

interface RuleEvaluationResult {
  ruleId: string;
  ruleName: string;
  triggered: boolean;
  action: string;
  actionValue: number | null;
  entityType: string;
  entityId: string;
  metric: string;
  currentValue: number;
  threshold: number;
  operator: string;
}

export class RulesEngine {
  constructor(private prisma: PrismaClient) {}

  async evaluate(storeId: string): Promise<RuleEvaluationResult[]> {
    const rules = await this.prisma.budgetRule.findMany({
      where: { storeId, isActive: true },
    });

    const results: RuleEvaluationResult[] = [];

    for (const rule of rules) {
      // Check cooldown
      if (rule.lastTriggeredAt) {
        const cooldownMs = rule.cooldownMinutes * 60 * 1000;
        if (Date.now() - rule.lastTriggeredAt.getTime() < cooldownMs) continue;
      }

      // Get active ads with their metrics for the lookback period
      const lookbackDate = new Date(Date.now() - rule.lookbackHours * 60 * 60 * 1000);

      const ads = await this.prisma.ad.findMany({
        where: {
          adSet: { campaign: { storeId } },
          status: 'ACTIVE',
        },
        include: {
          metrics: {
            where: { date: { gte: lookbackDate } },
          },
          adSet: true,
        },
      });

      for (const ad of ads) {
        const aggregated = this.aggregateMetrics(ad.metrics);
        const metricValue = this.getMetricValue(aggregated, rule.metric);

        if (metricValue === null) continue;

        const triggered = this.evaluateOperator(
          metricValue,
          rule.operator,
          Number(rule.threshold),
        );

        if (triggered) {
          results.push({
            ruleId: rule.id,
            ruleName: rule.name,
            triggered: true,
            action: rule.action,
            actionValue: rule.actionValue ? Number(rule.actionValue) : null,
            entityType: rule.action === 'PAUSE_ADSET' ? 'AdSet' : 'Ad',
            entityId: rule.action === 'PAUSE_ADSET' ? ad.adSetId : ad.id,
            metric: rule.metric,
            currentValue: metricValue,
            threshold: Number(rule.threshold),
            operator: rule.operator,
          });

          // Update last triggered time
          await this.prisma.budgetRule.update({
            where: { id: rule.id },
            data: { lastTriggeredAt: new Date() },
          });
        }
      }
    }

    return results;
  }

  async applyActions(
    storeId: string,
    results: RuleEvaluationResult[],
  ): Promise<void> {
    for (const result of results) {
      if (!result.triggered) continue;

      switch (result.action) {
        case 'PAUSE_AD':
          await this.prisma.ad.update({
            where: { id: result.entityId },
            data: { status: 'PAUSED' },
          });
          break;

        case 'PAUSE_ADSET':
          await this.prisma.adSet.update({
            where: { id: result.entityId },
            data: { status: 'PAUSED' },
          });
          break;

        case 'REDUCE_BUDGET': {
          const reductionPct = result.actionValue || 20;
          const adSet = await this.prisma.adSet.findUnique({
            where: { id: result.entityId },
          });
          if (adSet) {
            const newBudget = Number(adSet.dailyBudget) * (1 - reductionPct / 100);
            await this.prisma.adSet.update({
              where: { id: result.entityId },
              data: { dailyBudget: Math.max(5, newBudget) },
            });
          }
          break;
        }

        case 'INCREASE_BUDGET': {
          const increasePct = result.actionValue || 20;
          const adSetInc = await this.prisma.adSet.findUnique({
            where: { id: result.entityId },
          });
          if (adSetInc) {
            const newBudget = Number(adSetInc.dailyBudget) * (1 + increasePct / 100);
            await this.prisma.adSet.update({
              where: { id: result.entityId },
              data: { dailyBudget: Math.min(500, newBudget) },
            });
          }
          break;
        }

        case 'KILL_SWITCH':
          // Pause all campaigns for this store
          await this.prisma.campaign.updateMany({
            where: { storeId, status: 'ACTIVE' },
            data: { status: 'PAUSED' },
          });
          await this.prisma.store.update({
            where: { id: storeId },
            data: { agentPaused: true },
          });
          break;
      }

      // Log the action
      await this.prisma.activityLog.create({
        data: {
          storeId,
          actor: 'optimizer',
          action: `RULE_TRIGGERED_${result.action}`,
          severity: result.action === 'KILL_SWITCH' ? 'CRITICAL' : 'WARNING',
          entityType: result.entityType,
          entityId: result.entityId,
          details: {
            ruleName: result.ruleName,
            metric: result.metric,
            currentValue: result.currentValue,
            threshold: result.threshold,
            operator: result.operator,
          },
        },
      });
    }
  }

  private aggregateMetrics(metrics: any[]): Record<string, number> {
    const totals = {
      impressions: 0,
      clicks: 0,
      conversions: 0,
      spend: 0,
      revenue: 0,
    };

    for (const m of metrics) {
      totals.impressions += m.impressions;
      totals.clicks += m.clicks;
      totals.conversions += m.conversions;
      totals.spend += Number(m.spend);
      totals.revenue += Number(m.revenue);
    }

    return {
      ...totals,
      roas: totals.spend > 0 ? totals.revenue / totals.spend : 0,
      cpa: totals.conversions > 0 ? totals.spend / totals.conversions : 0,
      ctr: totals.impressions > 0 ? totals.clicks / totals.impressions : 0,
      frequency: 0, // Would need reach data
    };
  }

  private getMetricValue(metrics: Record<string, number>, metricName: string): number | null {
    return metrics[metricName] ?? null;
  }

  private evaluateOperator(value: number, operator: string, threshold: number): boolean {
    switch (operator) {
      case 'gt': return value > threshold;
      case 'lt': return value < threshold;
      case 'gte': return value >= threshold;
      case 'lte': return value <= threshold;
      case 'eq': return Math.abs(value - threshold) < 0.0001;
      default: return false;
    }
  }
}
