import { Worker, Job } from 'bullmq';
import { PrismaClient } from '@prisma/client';
import Anthropic from '@anthropic-ai/sdk';
import { connection, copyRefreshQueue } from './queues';
import IORedis from 'ioredis';
import { randomBytes } from 'crypto';

const prisma = new PrismaClient();
const redis = new IORedis(process.env.REDIS_URL!);

/**
 * Fatigue Detection Worker
 *
 * Tasks 57-63: Check frequency + CTR trends. Detect fatigue.
 * Auto-generate fresh variants. Create new ads, pause fatigued ones.
 */

const FATIGUE_FREQUENCY_THRESHOLD = 3.0; // Task 57: frequency > 3x = potential fatigue
const CTR_DECLINE_THRESHOLD = 0.2; // 20% CTR decline over 7 days
const MIN_IMPRESSIONS_FOR_FATIGUE = 1000;

export function createFatigueWorker() {
  const worker = new Worker(
    'fatigue-detection',
    async (job: Job) => {
      console.log(`[fatigue] Starting fatigue detection, job ${job.id}`);

      const workspaces = await prisma.workspace.findMany({
        where: { agentEnabled: true, agentPaused: false },
        select: { id: true, approvalMode: true },
      });

      let detected = 0;

      for (const workspace of workspaces) {
        try {
          const isKilled = await redis.get(`killswitch:${workspace.id}`);
          if (isKilled) continue;

          const fatigued = await detectFatigue(workspace.id, workspace.approvalMode);
          detected += fatigued;

          await redis.set(`fatigue:${workspace.id}:lastRun`, new Date().toISOString());
        } catch (err) {
          console.error(`[fatigue] Error for workspace ${workspace.id}:`, err);
        }
      }

      return { detected, workspaces: workspaces.length };
    },
    {
      connection,
      concurrency: 1,
    }
  );

  worker.on('failed', (job, err) => {
    console.error(`[fatigue] Job ${job?.id} failed:`, err.message);
  });

  return worker;
}

async function detectFatigue(workspaceId: string, approvalMode: boolean): Promise<number> {
  // Get active variants with sufficient impressions
  const variants = await prisma.adVariant.findMany({
    where: {
      workspaceId,
      status: 'ACTIVE',
      impressions: { gte: MIN_IMPRESSIONS_FOR_FATIGUE },
    },
    include: {
      ads: {
        where: { status: 'ACTIVE' },
        select: { id: true, frequency: true },
      },
      product: { select: { id: true, title: true, description: true, price: true, tags: true, productType: true } },
    },
  });

  let fatigueCount = 0;

  for (const variant of variants) {
    if (variant.isFatigued) continue;

    // Task 57: Check frequency
    const maxFrequency = variant.ads.reduce(
      (max, ad) => Math.max(max, ad.frequency || 0),
      0
    );

    // Task 58: Check CTR trend (rolling 7-day)
    const ctr7d = variant.ctr7dTrend || [];
    const ctrDeclining = isCTRDeclining(ctr7d);

    // Task 63: Predict fatigue
    const currentCTR = variant.impressions > 0 ? variant.clicks / variant.impressions : 0;
    const predictedFatigueDays = predictFatigue(ctr7d, maxFrequency);

    const isFatigued =
      (maxFrequency >= FATIGUE_FREQUENCY_THRESHOLD && ctrDeclining) ||
      (ctr7d.length >= 5 && ctrDeclining && currentCTR < 0.005); // CTR below 0.5%

    if (!isFatigued) {
      // Update fatigue prediction score
      await prisma.adVariant.update({
        where: { id: variant.id },
        data: { fatigueScore: predictedFatigueDays },
      });
      continue;
    }

    fatigueCount++;

    // Record fatigue event
    await prisma.fatigueEvent.create({
      data: {
        workspaceId,
        variantId: variant.id,
        frequencyBefore: maxFrequency,
        ctrBefore: currentCTR,
        ctrTrend: ctr7d,
        predictedFatigueDays,
      },
    });

    // Log decision
    await prisma.agentDecision.create({
      data: {
        workspaceId,
        decisionType: 'FATIGUE_DETECTED',
        severity: 'WARNING',
        entityType: 'AdVariant',
        entityId: variant.id,
        reason: `Fatigue detected for "${variant.headline}" - Frequency: ${maxFrequency.toFixed(1)}x, CTR declining ${ctr7d.length >= 2 ? `from ${(ctr7d[0] * 100).toFixed(2)}% to ${(ctr7d[ctr7d.length - 1] * 100).toFixed(2)}%` : ''}. Triggering copy refresh.`,
        detailsJson: {
          frequency: maxFrequency,
          ctr7d,
          currentCTR,
          predictedFatigueDays,
        },
        requiresApproval: approvalMode,
        approvalStatus: approvalMode ? 'PENDING' : 'AUTO_APPROVED',
      },
    });

    if (!approvalMode) {
      // Pause the fatigued variant
      await prisma.adVariant.update({
        where: { id: variant.id },
        data: { isFatigued: true, status: 'FATIGUED' },
      });

      // Trigger copy refresh to generate replacements
      if (variant.product) {
        await copyRefreshQueue.add('refresh', {
          workspaceId,
          productId: variant.product.id,
          fatiguedVariantId: variant.id,
          angle: variant.angle,
          product: variant.product,
        });
      }
    }

    // Publish SSE update
    await redis.publish(
      `sse:${workspaceId}`,
      JSON.stringify({
        event: 'fatigue_detected',
        data: {
          variantId: variant.id,
          headline: variant.headline,
          frequency: maxFrequency,
          timestamp: new Date().toISOString(),
        },
      })
    );
  }

  return fatigueCount;
}

function isCTRDeclining(ctr7d: number[]): boolean {
  if (ctr7d.length < 3) return false;

  const first3Avg = ctr7d.slice(0, 3).reduce((a, b) => a + b, 0) / 3;
  const last3Avg = ctr7d.slice(-3).reduce((a, b) => a + b, 0) / 3;

  if (first3Avg === 0) return false;
  const decline = (first3Avg - last3Avg) / first3Avg;
  return decline >= CTR_DECLINE_THRESHOLD;
}

function predictFatigue(ctr7d: number[], frequency: number): number {
  // Simple linear extrapolation: estimate days until CTR drops below threshold
  if (ctr7d.length < 2) return 30; // Default: assume 30 days

  const dailyDecline = ctr7d.length >= 2
    ? (ctr7d[0] - ctr7d[ctr7d.length - 1]) / ctr7d.length
    : 0;

  if (dailyDecline <= 0) return 30; // CTR is stable or increasing

  const currentCTR = ctr7d[ctr7d.length - 1];
  const threshold = 0.005; // 0.5% CTR threshold

  if (currentCTR <= threshold) return 0; // Already fatigued

  const daysToThreshold = (currentCTR - threshold) / dailyDecline;

  // Factor in frequency: higher frequency accelerates fatigue
  const frequencyMultiplier = frequency > 2 ? 1 / (frequency / 2) : 1;

  return Math.max(0, Math.round(daysToThreshold * frequencyMultiplier));
}
