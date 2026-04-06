/**
 * Creative Fatigue Detector - Detect, forecast, and refresh fatigued ads
 * Tasks 57-63
 */

import { prisma } from '@/lib/db';
import { generateFreshVariants } from '@/services/ai/copy-generator';
import type { CopyAngle } from '@prisma/client';

// ── Types ───────────────────────────────────────────────────

interface FatigueCheckResult {
  variantId: string;
  headline: string;
  isFatigued: boolean;
  frequency: number;
  ctrDeclinePct: number;
  ctrTrend: number[];
  forecastDays: number | null;
  action: 'none' | 'warning' | 'refresh';
}

interface FatigueDetectionResult {
  checked: number;
  fatigued: number;
  refreshed: number;
  results: FatigueCheckResult[];
}

interface FatigueForecast {
  variantId: string;
  currentCTR: number;
  trendSlope: number; // CTR change per day
  estimatedDaysUntilFatigue: number;
  confidence: 'high' | 'medium' | 'low';
}

// ── Linear Regression ───────────────────────────────────────

function linearRegression(
  xs: number[],
  ys: number[]
): { slope: number; intercept: number; r2: number } {
  const n = xs.length;
  if (n < 2) return { slope: 0, intercept: ys[0] ?? 0, r2: 0 };

  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumX2 = 0;
  let sumY2 = 0;

  for (let i = 0; i < n; i++) {
    sumX += xs[i];
    sumY += ys[i];
    sumXY += xs[i] * ys[i];
    sumX2 += xs[i] * xs[i];
    sumY2 += ys[i] * ys[i];
  }

  const denominator = n * sumX2 - sumX * sumX;
  if (denominator === 0) return { slope: 0, intercept: sumY / n, r2: 0 };

  const slope = (n * sumXY - sumX * sumY) / denominator;
  const intercept = (sumY - slope * sumX) / n;

  // R-squared
  const yMean = sumY / n;
  let ssRes = 0;
  let ssTot = 0;
  for (let i = 0; i < n; i++) {
    const predicted = slope * xs[i] + intercept;
    ssRes += Math.pow(ys[i] - predicted, 2);
    ssTot += Math.pow(ys[i] - yMean, 2);
  }
  const r2 = ssTot > 0 ? 1 - ssRes / ssTot : 0;

  return { slope, intercept, r2 };
}

// ── Fatigue Detector Class ──────────────────────────────────

export class FatigueDetector {
  // Thresholds
  private readonly frequencyThreshold = 3.5;
  private readonly ctrDeclineThreshold = 0.15; // 15% decline
  private readonly ctrWindowDays = 7;

  /**
   * Check all active variants for fatigue indicators.
   * Tasks 57-63
   */
  async detectFatigue(workspaceId: string): Promise<FatigueDetectionResult> {
    const variants = await prisma.adVariant.findMany({
      where: {
        workspaceId,
        status: 'ACTIVE',
        impressions: { gt: 100 }, // Need meaningful data
      },
      select: {
        id: true,
        headline: true,
        productId: true,
        angle: true,
        ctr7dTrend: true,
        impressions: true,
        clicks: true,
        ads: {
          select: {
            id: true,
            frequency: true,
            metrics: {
              select: {
                frequency: true,
                ctr: true,
                date: true,
              },
              orderBy: { date: 'desc' },
              take: this.ctrWindowDays,
            },
          },
        },
      },
    });

    const results: FatigueCheckResult[] = [];
    let fatiguedCount = 0;
    let refreshedCount = 0;

    for (const variant of variants) {
      // Get average frequency across all ads
      const frequencies = variant.ads
        .map((a) => a.frequency)
        .filter((f): f is number => f !== null);
      const avgFrequency =
        frequencies.length > 0
          ? frequencies.reduce((s, f) => s + f, 0) / frequencies.length
          : 0;

      // Get CTR trend from metrics
      const allDailyMetrics = variant.ads.flatMap((a) => a.metrics);
      const dailyCtrByDate = new Map<string, number[]>();

      for (const m of allDailyMetrics) {
        if (m.ctr === null) continue;
        const dateKey = m.date.toISOString().slice(0, 10);
        if (!dailyCtrByDate.has(dateKey)) {
          dailyCtrByDate.set(dateKey, []);
        }
        dailyCtrByDate.get(dateKey)!.push(m.ctr);
      }

      // Average CTR per day, sorted chronologically
      const dailyCtrs = Array.from(dailyCtrByDate.entries())
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([, ctrs]) => ctrs.reduce((s, c) => s + c, 0) / ctrs.length);

      // Use ctr7dTrend from DB if available, otherwise use computed
      const ctrTrend =
        variant.ctr7dTrend.length >= 3
          ? variant.ctr7dTrend
          : dailyCtrs.length >= 3
            ? dailyCtrs
            : [];

      // Calculate CTR decline over window
      let ctrDeclinePct = 0;
      if (ctrTrend.length >= 3) {
        const firstHalf = ctrTrend.slice(0, Math.floor(ctrTrend.length / 2));
        const secondHalf = ctrTrend.slice(Math.floor(ctrTrend.length / 2));

        const avgFirst =
          firstHalf.reduce((s, c) => s + c, 0) / firstHalf.length;
        const avgSecond =
          secondHalf.reduce((s, c) => s + c, 0) / secondHalf.length;

        if (avgFirst > 0) {
          ctrDeclinePct = (avgFirst - avgSecond) / avgFirst;
        }
      }

      // Check fatigue conditions
      const isFatigued =
        avgFrequency > this.frequencyThreshold &&
        ctrDeclinePct > this.ctrDeclineThreshold;

      // Forecast fatigue
      const forecast = this.forecastFatigueFromTrend(variant.id, ctrTrend, avgFrequency);

      let action: FatigueCheckResult['action'] = 'none';
      if (isFatigued) {
        action = 'refresh';
      } else if (
        avgFrequency > this.frequencyThreshold * 0.8 ||
        ctrDeclinePct > this.ctrDeclineThreshold * 0.7
      ) {
        action = 'warning';
      }

      results.push({
        variantId: variant.id,
        headline: variant.headline,
        isFatigued,
        frequency: Math.round(avgFrequency * 100) / 100,
        ctrDeclinePct: Math.round(ctrDeclinePct * 1000) / 10, // as percentage
        ctrTrend,
        forecastDays: forecast?.estimatedDaysUntilFatigue ?? null,
        action,
      });

      if (isFatigued) {
        fatiguedCount++;

        // Auto-generate 3 fresh variants
        const newVariantIds = await generateFreshVariants(
          workspaceId,
          variant.productId,
          [variant.angle],
          3
        );

        // Pause fatigued variant
        await prisma.adVariant.update({
          where: { id: variant.id },
          data: {
            status: 'FATIGUED',
            isFatigued: true,
            fatigueScore: forecast?.estimatedDaysUntilFatigue ?? 0,
          },
        });

        // Activate new variants
        for (const newId of newVariantIds) {
          await prisma.adVariant.update({
            where: { id: newId },
            data: { status: 'ACTIVE' },
          });
        }

        // Log FatigueEvent
        await prisma.fatigueEvent.create({
          data: {
            workspaceId,
            variantId: variant.id,
            frequencyBefore: avgFrequency,
            ctrBefore: ctrTrend.length > 0 ? ctrTrend[ctrTrend.length - 1] : 0,
            ctrTrend,
            newVariantIds,
            predictedFatigueDays: forecast?.estimatedDaysUntilFatigue ?? null,
          },
        });

        // Log AgentDecision
        await prisma.agentDecision.create({
          data: {
            workspaceId,
            decisionType: 'FATIGUE_REFRESHED',
            severity: 'WARNING',
            entityType: 'AdVariant',
            entityId: variant.id,
            reason: `Fatigue detected on "${variant.headline.slice(0, 30)}..." — frequency ${avgFrequency.toFixed(1)}, CTR declined ${(ctrDeclinePct * 100).toFixed(0)}% over 7 days. Generated ${newVariantIds.length} fresh variants and paused original.`,
            detailsJson: {
              frequencyBefore: avgFrequency,
              ctrDeclinePct,
              ctrTrend,
              newVariantIds,
            },
            previousState: {
              status: 'ACTIVE',
              frequency: avgFrequency,
            },
          },
        });

        refreshedCount++;
      }

      // Update fatigue score on variant
      if (forecast && !isFatigued) {
        await prisma.adVariant.update({
          where: { id: variant.id },
          data: {
            fatigueScore: forecast.estimatedDaysUntilFatigue,
          },
        });
      }
    }

    return {
      checked: variants.length,
      fatigued: fatiguedCount,
      refreshed: refreshedCount,
      results,
    };
  }

  /**
   * Forecast days until fatigue based on CTR trend (linear regression).
   * Task 63
   */
  forecastFatigue(
    variantId: string,
    ctrTrend: number[],
    currentFrequency: number
  ): FatigueForecast | null {
    return this.forecastFatigueFromTrend(variantId, ctrTrend, currentFrequency);
  }

  private forecastFatigueFromTrend(
    variantId: string,
    ctrTrend: number[],
    currentFrequency: number
  ): FatigueForecast | null {
    if (ctrTrend.length < 3) return null;

    const xs = ctrTrend.map((_, i) => i);
    const { slope, intercept, r2 } = linearRegression(xs, ctrTrend);

    // Current CTR (latest value)
    const currentCTR = ctrTrend[ctrTrend.length - 1];

    if (slope >= 0) {
      // CTR is not declining
      return {
        variantId,
        currentCTR,
        trendSlope: slope,
        estimatedDaysUntilFatigue: 999, // effectively infinite
        confidence: r2 > 0.7 ? 'high' : r2 > 0.4 ? 'medium' : 'low',
      };
    }

    // Calculate when CTR will decline by 15% from its starting value
    const targetCTR = intercept * (1 - this.ctrDeclineThreshold);
    const daysUntilTarget = targetCTR > 0 ? (targetCTR - currentCTR) / slope : 999;

    // Also factor in frequency growth
    // If frequency is already high, fatigue comes sooner
    const frequencyMultiplier =
      currentFrequency > this.frequencyThreshold
        ? 0.5
        : currentFrequency > this.frequencyThreshold * 0.7
          ? 0.8
          : 1.0;

    const adjustedDays = Math.max(0, Math.round(daysUntilTarget * frequencyMultiplier));

    return {
      variantId,
      currentCTR,
      trendSlope: Math.round(slope * 10000) / 10000,
      estimatedDaysUntilFatigue: adjustedDays,
      confidence: r2 > 0.7 ? 'high' : r2 > 0.4 ? 'medium' : 'low',
    };
  }

  /**
   * Refresh a single variant - generate new copy variants.
   */
  async refreshVariant(variantId: string): Promise<string[]> {
    const variant = await prisma.adVariant.findUniqueOrThrow({
      where: { id: variantId },
      select: {
        workspaceId: true,
        productId: true,
        angle: true,
        headline: true,
        ads: {
          select: { frequency: true },
        },
        ctr7dTrend: true,
      },
    });

    const frequency =
      variant.ads
        .map((a) => a.frequency)
        .filter((f): f is number => f !== null)
        .reduce((s, f) => s + f, 0) / Math.max(variant.ads.length, 1) || 0;

    // Generate fresh variants
    const newVariantIds = await generateFreshVariants(
      variant.workspaceId,
      variant.productId,
      [variant.angle],
      3
    );

    // Pause old variant
    await prisma.adVariant.update({
      where: { id: variantId },
      data: {
        status: 'FATIGUED',
        isFatigued: true,
      },
    });

    // Activate new ones
    for (const newId of newVariantIds) {
      await prisma.adVariant.update({
        where: { id: newId },
        data: { status: 'ACTIVE' },
      });
    }

    // Log event
    await prisma.fatigueEvent.create({
      data: {
        workspaceId: variant.workspaceId,
        variantId,
        frequencyBefore: frequency,
        ctrBefore:
          variant.ctr7dTrend.length > 0
            ? variant.ctr7dTrend[variant.ctr7dTrend.length - 1]
            : 0,
        ctrTrend: variant.ctr7dTrend,
        newVariantIds,
      },
    });

    await prisma.agentDecision.create({
      data: {
        workspaceId: variant.workspaceId,
        decisionType: 'FATIGUE_REFRESHED',
        severity: 'INFO',
        entityType: 'AdVariant',
        entityId: variantId,
        reason: `Manual refresh triggered for "${variant.headline.slice(0, 30)}..." — generated ${newVariantIds.length} replacement variants.`,
        detailsJson: { newVariantIds, frequency },
      },
    });

    return newVariantIds;
  }
}
