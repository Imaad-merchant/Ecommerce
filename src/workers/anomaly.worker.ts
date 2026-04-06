import { Worker, Job } from 'bullmq';
import { PrismaClient } from '@prisma/client';
import { connection } from './queues';
import IORedis from 'ioredis';

const prisma = new PrismaClient();
const redis = new IORedis(process.env.REDIS_URL!);

/**
 * Anomaly Detection Worker
 *
 * Task 94: Check if spend spikes >2x normal in 1 hour.
 * If so, pause campaigns and alert.
 */

export function createAnomalyWorker() {
  const worker = new Worker(
    'anomaly-detection',
    async (job: Job) => {
      console.log(`[anomaly] Starting anomaly detection, job ${job.id}`);

      const workspaces = await prisma.workspace.findMany({
        where: { agentEnabled: true, agentPaused: false },
        select: { id: true },
      });

      let anomalies = 0;

      for (const workspace of workspaces) {
        try {
          const isKilled = await redis.get(`killswitch:${workspace.id}`);
          if (isKilled) continue;

          const found = await checkAnomalies(workspace.id);
          if (found) anomalies++;
        } catch (err) {
          console.error(`[anomaly] Error for workspace ${workspace.id}:`, err);
        }
      }

      return { anomalies, workspaces: workspaces.length };
    },
    {
      connection,
      concurrency: 2,
    }
  );

  worker.on('failed', (job, err) => {
    console.error(`[anomaly] Job ${job?.id} failed:`, err.message);
  });

  return worker;
}

async function checkAnomalies(workspaceId: string): Promise<boolean> {
  const config = await prisma.budgetConfig.findUnique({
    where: { workspaceId },
  });

  const anomalyMultiplier = config?.anomalyMultiplier ?? 2.0;
  const maxDailySpend = config ? Number(config.maxDailySpend) : 1000;

  // Get spend in the last hour
  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const recentSpend = await prisma.metricSnapshot.aggregate({
    where: {
      workspaceId,
      fetchedAt: { gte: oneHourAgo },
    },
    _sum: { spend: true },
  });

  const hourlySpend = Number(recentSpend._sum.spend ?? 0);

  // Calculate normal hourly rate (average of last 7 days)
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  const weeklySpend = await prisma.metricSnapshot.aggregate({
    where: {
      workspaceId,
      date: { gte: sevenDaysAgo },
    },
    _sum: { spend: true },
  });

  const totalWeeklySpend = Number(weeklySpend._sum.spend ?? 0);
  const normalHourlyRate = totalWeeklySpend / (7 * 24); // Average hourly spend

  // Check for anomaly: spend > multiplier * normal rate
  const isSpendAnomaly = normalHourlyRate > 0 && hourlySpend > anomalyMultiplier * normalHourlyRate;

  // Also check absolute daily cap
  const todaySpend = await prisma.metricSnapshot.aggregate({
    where: {
      workspaceId,
      date: { gte: today },
    },
    _sum: { spend: true },
  });

  const dailySpendSoFar = Number(todaySpend._sum.spend ?? 0);
  const isDailyCapHit = dailySpendSoFar >= maxDailySpend;

  if (!isSpendAnomaly && !isDailyCapHit) {
    return false;
  }

  // ── Anomaly detected! ──────────────────────────────────────

  if (isSpendAnomaly) {
    console.warn(
      `[anomaly] SPEND SPIKE detected for workspace ${workspaceId}: ` +
      `$${hourlySpend.toFixed(2)}/hr vs normal $${normalHourlyRate.toFixed(2)}/hr ` +
      `(${(hourlySpend / normalHourlyRate).toFixed(1)}x)`
    );

    // Pause all active campaigns
    const activeCampaigns = await prisma.campaign.findMany({
      where: { workspaceId, status: 'ACTIVE' },
      select: { id: true, name: true, spendToday: true },
    });

    await prisma.campaign.updateMany({
      where: { workspaceId, status: 'ACTIVE' },
      data: { status: 'PAUSED' },
    });

    // Log critical decision
    await prisma.agentDecision.create({
      data: {
        workspaceId,
        decisionType: 'ANOMALY_DETECTED',
        severity: 'CRITICAL',
        entityType: 'Workspace',
        entityId: workspaceId,
        reason: `SPEND ANOMALY: $${hourlySpend.toFixed(2)}/hr detected (${(hourlySpend / normalHourlyRate).toFixed(1)}x above normal $${normalHourlyRate.toFixed(2)}/hr). ${activeCampaigns.length} campaigns auto-paused.`,
        detailsJson: {
          hourlySpend,
          normalHourlyRate,
          multiplier: hourlySpend / normalHourlyRate,
          threshold: anomalyMultiplier,
          pausedCampaigns: activeCampaigns.map((c) => ({ id: c.id, name: c.name })),
        },
        previousState: {
          campaigns: activeCampaigns.map((c) => ({ id: c.id, status: 'ACTIVE' })),
        },
      },
    });
  }

  if (isDailyCapHit) {
    console.warn(
      `[anomaly] DAILY CAP HIT for workspace ${workspaceId}: ` +
      `$${dailySpendSoFar.toFixed(2)} / $${maxDailySpend.toFixed(2)}`
    );

    await prisma.agentDecision.create({
      data: {
        workspaceId,
        decisionType: 'SPEND_CAP_HIT',
        severity: 'WARNING',
        entityType: 'Workspace',
        entityId: workspaceId,
        reason: `Daily spend cap reached: $${dailySpendSoFar.toFixed(2)} of $${maxDailySpend.toFixed(2)} maximum. Consider adjusting budget caps or reviewing campaign performance.`,
        detailsJson: {
          dailySpendSoFar,
          maxDailySpend,
        },
      },
    });
  }

  // Publish SSE alert
  await redis.publish(
    `sse:${workspaceId}`,
    JSON.stringify({
      event: 'anomaly_detected',
      data: {
        type: isSpendAnomaly ? 'spend_spike' : 'daily_cap',
        hourlySpend,
        normalHourlyRate,
        dailySpendSoFar,
        maxDailySpend,
        timestamp: new Date().toISOString(),
      },
    })
  );

  return true;
}
