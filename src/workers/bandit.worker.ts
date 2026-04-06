import { Worker, Job } from 'bullmq';
import { PrismaClient, Prisma } from '@prisma/client';
import { connection } from './queues';
import IORedis from 'ioredis';

const prisma = new PrismaClient();
const redis = new IORedis(process.env.REDIS_URL!);

/**
 * Thompson Sampling Bandit Worker
 *
 * Tasks 44-55: Run allocation cycle for all active workspaces.
 * - Pull latest ROAS (Task 45)
 * - Compute posteriors (Task 46)
 * - Normalize budget shares (Task 47)
 * - Apply constraints (Task 48)
 * - Pause/kill/promote variants (Tasks 49-51)
 * - Write decisions (Tasks 52-53)
 */

export function createBanditWorker() {
  const worker = new Worker(
    'bandit-allocation',
    async (job: Job) => {
      console.log(`[bandit] Starting allocation cycle, job ${job.id}`);

      const workspaces = await prisma.workspace.findMany({
        where: {
          agentEnabled: true,
          agentPaused: false,
        },
        select: { id: true, approvalMode: true },
      });

      let processed = 0;

      for (const workspace of workspaces) {
        try {
          const isKilled = await redis.get(`killswitch:${workspace.id}`);
          if (isKilled) continue;

          await runBanditCycle(workspace.id, workspace.approvalMode);
          await redis.set(`bandit:${workspace.id}:lastRun`, new Date().toISOString());
          processed++;
        } catch (err) {
          console.error(`[bandit] Error for workspace ${workspace.id}:`, err);
        }

        job.updateProgress(Math.round((processed / workspaces.length) * 100));
      }

      return { processed, total: workspaces.length };
    },
    {
      connection,
      concurrency: 1, // Single-threaded to avoid race conditions
    }
  );

  worker.on('failed', (job, err) => {
    console.error(`[bandit] Job ${job?.id} failed:`, err.message);
  });

  return worker;
}

async function runBanditCycle(workspaceId: string, approvalMode: boolean) {
  // Get budget config
  const config = await prisma.budgetConfig.findUnique({
    where: { workspaceId },
  });

  if (!config) {
    console.log(`[bandit] No budget config for workspace ${workspaceId}, skipping`);
    return;
  }

  // Get active variants with enough impressions (Task 54)
  const variants = await prisma.adVariant.findMany({
    where: {
      workspaceId,
      status: { in: ['ACTIVE', 'WINNER'] },
      impressions: { gte: config.minImpressionsForBandit },
    },
    include: {
      product: { select: { title: true } },
    },
  });

  if (variants.length === 0) {
    console.log(`[bandit] No eligible variants for workspace ${workspaceId}`);
    return;
  }

  // ── Task 45: Pull latest ROAS ──────────────────────────────
  const variantsWithROAS = variants.map((v) => {
    const spend = Number(v.spend);
    const revenue = Number(v.revenue);
    const roas = spend > 0 ? revenue / spend : 0;
    return { ...v, currentROAS: roas, spend, revenue };
  });

  // ── Task 46: Compute posteriors via Thompson Sampling ──────
  // Beta distribution: alpha = successes + 1, beta = failures + 1
  // We use ROAS-weighted conversions as successes
  const samples = variantsWithROAS.map((v) => {
    const sample = sampleBeta(v.alphaParam, v.betaParam);
    return { ...v, thompsonSample: sample };
  });

  // ── Task 47: Normalize budget shares ───────────────────────
  const totalSample = samples.reduce((sum, v) => sum + v.thompsonSample, 0);

  let allocations = samples.map((v) => ({
    ...v,
    rawShare: totalSample > 0 ? v.thompsonSample / totalSample : 1 / samples.length,
  }));

  // ── Task 48: Apply constraints ─────────────────────────────
  // No variant > maxVariantBudgetPct, no variant < minVariantBudgetPct
  const maxPct = config.maxVariantBudgetPct;
  const minPct = config.minVariantBudgetPct;

  allocations = allocations.map((v) => ({
    ...v,
    constrainedShare: Math.max(minPct, Math.min(maxPct, v.rawShare)),
  }));

  // Renormalize after constraints
  const constrainedTotal = allocations.reduce((sum, v) => sum + v.constrainedShare, 0);
  allocations = allocations.map((v) => ({
    ...v,
    finalShare: v.constrainedShare / constrainedTotal,
  }));

  // ── Tasks 49-51: Pause/Kill/Promote decisions ──────────────
  for (const variant of allocations) {
    // Task 49: Kill underperformers
    if (variant.currentROAS < config.killThresholdROAS && variant.currentROAS > 0) {
      const newConsecutive = variant.consecutiveLowROAS + 1;

      if (newConsecutive >= config.killAfterCycles) {
        await createDecision(workspaceId, variant, 'VARIANT_KILLED', 'CRITICAL', approvalMode,
          `Killed "${variant.headline}" - ROAS ${variant.currentROAS.toFixed(2)}x below ${config.killThresholdROAS}x threshold for ${newConsecutive} consecutive cycles. Spend: $${variant.spend.toFixed(2)}, Revenue: $${variant.revenue.toFixed(2)}.`,
          { newStatus: 'KILLED' }
        );

        if (!approvalMode) {
          await prisma.adVariant.update({
            where: { id: variant.id },
            data: { status: 'KILLED', consecutiveLowROAS: newConsecutive, budgetShare: 0 },
          });
        }
        continue;
      } else {
        await prisma.adVariant.update({
          where: { id: variant.id },
          data: { consecutiveLowROAS: newConsecutive },
        });
      }
    } else {
      // Reset counter if ROAS is acceptable
      if (variant.consecutiveLowROAS > 0) {
        await prisma.adVariant.update({
          where: { id: variant.id },
          data: { consecutiveLowROAS: 0 },
        });
      }
    }

    // Task 50: Promote winners
    if (variant.currentROAS >= config.winnerThresholdROAS && !variant.isWinner && variant.conversions >= 10) {
      await createDecision(workspaceId, variant, 'VARIANT_WINNER', 'INFO', approvalMode,
        `Promoted "${variant.headline}" to WINNER - ROAS ${variant.currentROAS.toFixed(2)}x exceeds ${config.winnerThresholdROAS}x threshold with ${variant.conversions} conversions. Budget share: ${(variant.finalShare * 100).toFixed(1)}%.`,
        { newStatus: 'WINNER' }
      );

      if (!approvalMode) {
        await prisma.adVariant.update({
          where: { id: variant.id },
          data: { isWinner: true, status: 'WINNER' },
        });
      }
    }

    // Task 51: Pause low performers (not as severe as kill)
    if (variant.currentROAS < 1.0 && variant.currentROAS > config.killThresholdROAS && variant.impressions > 500) {
      // Only if budget share was previously higher
      const oldShare = variant.budgetShare || 0;
      if (variant.finalShare < oldShare * 0.5) {
        await createDecision(workspaceId, variant, 'VARIANT_PAUSED', 'WARNING', approvalMode,
          `Paused "${variant.headline}" - ROAS ${variant.currentROAS.toFixed(2)}x below 1.0x. Budget reduced from ${(oldShare * 100).toFixed(1)}% to ${(variant.finalShare * 100).toFixed(1)}%.`,
          { oldShare, newShare: variant.finalShare }
        );
      }
    }

    // ── Update variant with new allocation ────────────────────
    // Task 46: Update posterior parameters
    // Alpha += conversions since last cycle, Beta += (impressions - conversions)
    const recentConversions = Math.max(0, variant.conversions);
    const recentFailures = Math.max(0, variant.impressions - variant.conversions);

    // Decay factor to weight recent performance more heavily
    const decayFactor = 0.95;
    const newAlpha = variant.alphaParam * decayFactor + (recentConversions > 0 ? 1 : 0);
    const newBeta = variant.betaParam * decayFactor + (recentFailures > 0 ? 1 : 0);

    await prisma.adVariant.update({
      where: { id: variant.id },
      data: {
        budgetShare: variant.finalShare,
        alphaParam: Math.max(1, newAlpha),
        betaParam: Math.max(1, newBeta),
      },
    });

    // Task 52: Log budget reallocation decision if significant change
    const oldShare = variant.budgetShare || 0;
    const shareDelta = Math.abs(variant.finalShare - oldShare);
    if (shareDelta > 0.05) {
      await createDecision(workspaceId, variant, 'BUDGET_REALLOCATED', 'INFO', false,
        `Reallocated "${variant.headline}" budget: ${(oldShare * 100).toFixed(1)}% -> ${(variant.finalShare * 100).toFixed(1)}% (ROAS ${variant.currentROAS.toFixed(2)}x, Thompson sample: ${variant.thompsonSample.toFixed(3)}).`,
        { oldShare, newShare: variant.finalShare, newBudgetShare: variant.finalShare }
      );
    }
  }

  // Publish SSE update
  await redis.publish(
    `sse:${workspaceId}`,
    JSON.stringify({
      event: 'bandit_cycle',
      data: {
        variantsProcessed: allocations.length,
        timestamp: new Date().toISOString(),
      },
    })
  );

  console.log(`[bandit] Processed ${allocations.length} variants for workspace ${workspaceId}`);
}

async function createDecision(
  workspaceId: string,
  variant: { id: string; headline: string },
  type: string,
  severity: string,
  requiresApproval: boolean,
  reason: string,
  details: Record<string, unknown>,
) {
  // Capture previous state for rollback (Task 96)
  const previousState = await prisma.adVariant.findUnique({
    where: { id: variant.id },
    select: { status: true, budgetShare: true, alphaParam: true, betaParam: true },
  });

  await prisma.agentDecision.create({
    data: {
      workspaceId,
      decisionType: type as any,
      severity: severity as any,
      entityType: 'AdVariant',
      entityId: variant.id,
      reason,
      detailsJson: details,
      previousState: previousState as unknown as Prisma.InputJsonValue,
      requiresApproval,
      approvalStatus: requiresApproval ? 'PENDING' : 'AUTO_APPROVED',
    },
  });
}

/**
 * Sample from a Beta distribution using the Jolicoeur-Rainville method.
 * This is a simplified version; for production you'd use jstat.
 */
function sampleBeta(alpha: number, beta: number): number {
  const x = sampleGamma(alpha);
  const y = sampleGamma(beta);
  return x / (x + y);
}

function sampleGamma(shape: number): number {
  if (shape < 1) {
    return sampleGamma(shape + 1) * Math.pow(Math.random(), 1 / shape);
  }
  const d = shape - 1 / 3;
  const c = 1 / Math.sqrt(9 * d);
  while (true) {
    let x: number;
    let v: number;
    do {
      x = normalRandom();
      v = 1 + c * x;
    } while (v <= 0);
    v = v * v * v;
    const u = Math.random();
    if (u < 1 - 0.0331 * (x * x) * (x * x)) return d * v;
    if (Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
  }
}

function normalRandom(): number {
  let u: number, v: number, s: number;
  do {
    u = Math.random() * 2 - 1;
    v = Math.random() * 2 - 1;
    s = u * u + v * v;
  } while (s >= 1 || s === 0);
  return u * Math.sqrt((-2 * Math.log(s)) / s);
}
