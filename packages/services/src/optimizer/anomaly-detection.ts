import { PrismaClient } from '@adpilot/db';
import { OPTIMIZATION_DEFAULTS } from '@adpilot/config';
import type { AnomalyAlert } from '@adpilot/types';

export class AnomalyDetector {
  constructor(private prisma: PrismaClient) {}

  async detect(storeId: string): Promise<AnomalyAlert[]> {
    const guardrail = await this.prisma.guardrail.findUnique({
      where: { storeId },
    });

    if (!guardrail || !guardrail.pauseOnAnomalySpike) return [];

    const alerts: AnomalyAlert[] = [];

    // Check spend anomalies at ad set level
    const spendAlerts = await this.detectSpendAnomalies(storeId, guardrail.anomalySpendThreshold);
    alerts.push(...spendAlerts);

    // Check CTR drops (could indicate creative fatigue or audience saturation)
    const ctrAlerts = await this.detectCtrDrops(storeId, guardrail.anomalyCtrThreshold);
    alerts.push(...ctrAlerts);

    // Check for zero-conversion ad sets with significant spend
    const zeroConvAlerts = await this.detectZeroConversions(storeId);
    alerts.push(...zeroConvAlerts);

    // Apply automatic actions for critical alerts
    for (const alert of alerts) {
      if (alert.severity === 'critical') {
        await this.applyAutoAction(storeId, alert);
      }
    }

    return alerts;
  }

  private async detectSpendAnomalies(storeId: string, threshold: number): Promise<AnomalyAlert[]> {
    const alerts: AnomalyAlert[] = [];
    const now = new Date();
    const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

    // Get ad sets with recent metrics
    const adSets = await this.prisma.adSet.findMany({
      where: {
        campaign: { storeId, status: 'ACTIVE' },
        status: 'ACTIVE',
      },
      include: {
        ads: {
          include: {
            metrics: {
              where: { date: { gte: sevenDaysAgo } },
              orderBy: { date: 'desc' },
            },
          },
        },
      },
    });

    for (const adSet of adSets) {
      const allMetrics = adSet.ads.flatMap(ad => ad.metrics);

      // Separate recent (last 24h) from baseline (previous 6 days)
      const recentSpend = allMetrics
        .filter(m => m.date >= oneDayAgo)
        .reduce((s, m) => s + Number(m.spend), 0);

      const baselineMetrics = allMetrics.filter(m => m.date < oneDayAgo);
      const baselineDays = Math.max(1, new Set(baselineMetrics.map(m => m.date.toISOString().slice(0, 10))).size);
      const avgDailySpend = baselineMetrics.reduce((s, m) => s + Number(m.spend), 0) / baselineDays;

      if (avgDailySpend > 0 && recentSpend > avgDailySpend * threshold) {
        const severity = recentSpend > avgDailySpend * threshold * 1.5 ? 'critical' : 'warning';

        alerts.push({
          type: 'spend_spike',
          entityType: 'AdSet',
          entityId: adSet.id,
          entityName: adSet.name,
          currentValue: recentSpend,
          expectedValue: avgDailySpend,
          deviation: recentSpend / avgDailySpend,
          severity,
          autoActionTaken: severity === 'critical' ? 'PAUSED' : null,
        });
      }
    }

    return alerts;
  }

  private async detectCtrDrops(storeId: string, ctrThreshold: number): Promise<AnomalyAlert[]> {
    const alerts: AnomalyAlert[] = [];
    const now = new Date();
    const twoDaysAgo = new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000);
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

    const adSets = await this.prisma.adSet.findMany({
      where: {
        campaign: { storeId, status: 'ACTIVE' },
        status: 'ACTIVE',
      },
      include: {
        ads: {
          include: {
            metrics: {
              where: { date: { gte: sevenDaysAgo } },
            },
          },
        },
      },
    });

    for (const adSet of adSets) {
      const allMetrics = adSet.ads.flatMap(ad => ad.metrics);

      const recentMetrics = allMetrics.filter(m => m.date >= twoDaysAgo);
      const baselineMetrics = allMetrics.filter(m => m.date < twoDaysAgo);

      const recentImpressions = recentMetrics.reduce((s, m) => s + m.impressions, 0);
      const recentClicks = recentMetrics.reduce((s, m) => s + m.clicks, 0);
      const baselineImpressions = baselineMetrics.reduce((s, m) => s + m.impressions, 0);
      const baselineClicks = baselineMetrics.reduce((s, m) => s + m.clicks, 0);

      if (recentImpressions < 100 || baselineImpressions < 100) continue;

      const recentCtr = recentClicks / recentImpressions;
      const baselineCtr = baselineClicks / baselineImpressions;

      if (baselineCtr > 0 && recentCtr < baselineCtr * ctrThreshold) {
        alerts.push({
          type: 'ctr_drop',
          entityType: 'AdSet',
          entityId: adSet.id,
          entityName: adSet.name,
          currentValue: recentCtr,
          expectedValue: baselineCtr,
          deviation: recentCtr / baselineCtr,
          severity: recentCtr < baselineCtr * 0.3 ? 'critical' : 'warning',
          autoActionTaken: null,
        });
      }
    }

    return alerts;
  }

  private async detectZeroConversions(storeId: string): Promise<AnomalyAlert[]> {
    const alerts: AnomalyAlert[] = [];
    const twoDaysAgo = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000);

    const adSets = await this.prisma.adSet.findMany({
      where: {
        campaign: { storeId, status: 'ACTIVE' },
        status: 'ACTIVE',
      },
      include: {
        ads: {
          include: {
            metrics: {
              where: { date: { gte: twoDaysAgo } },
            },
          },
        },
      },
    });

    for (const adSet of adSets) {
      const allMetrics = adSet.ads.flatMap(ad => ad.metrics);
      const totalSpend = allMetrics.reduce((s, m) => s + Number(m.spend), 0);
      const totalConversions = allMetrics.reduce((s, m) => s + m.conversions, 0);

      // Alert if spending > $50 with zero conversions in 2 days
      if (totalSpend > 50 && totalConversions === 0) {
        alerts.push({
          type: 'zero_conversions',
          entityType: 'AdSet',
          entityId: adSet.id,
          entityName: adSet.name,
          currentValue: totalConversions,
          expectedValue: 1,
          deviation: 0,
          severity: totalSpend > 100 ? 'critical' : 'warning',
          autoActionTaken: totalSpend > 100 ? 'PAUSED' : null,
        });
      }
    }

    return alerts;
  }

  private async applyAutoAction(storeId: string, alert: AnomalyAlert): Promise<void> {
    if (!alert.autoActionTaken) return;

    if (alert.autoActionTaken === 'PAUSED') {
      if (alert.entityType === 'AdSet') {
        await this.prisma.adSet.update({
          where: { id: alert.entityId },
          data: { status: 'PAUSED' },
        });
      }
    }

    await this.prisma.activityLog.create({
      data: {
        storeId,
        actor: 'anomaly-detector',
        action: `ANOMALY_${alert.type.toUpperCase()}`,
        severity: alert.severity === 'critical' ? 'CRITICAL' : 'WARNING',
        entityType: alert.entityType,
        entityId: alert.entityId,
        details: {
          type: alert.type,
          currentValue: alert.currentValue,
          expectedValue: alert.expectedValue,
          deviation: alert.deviation,
          autoAction: alert.autoActionTaken,
        },
      },
    });
  }
}
