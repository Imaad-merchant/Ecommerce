import { Worker, Job } from 'bullmq';
import { PrismaClient } from '@prisma/client';
import { connection } from './queues';

const prisma = new PrismaClient();

/**
 * Usage Metering Worker
 *
 * Task 10: Track ad spend under management per workspace per month.
 * Runs hourly to aggregate spend from MetricSnapshot into UsageRecord.
 */

export function createUsageMeterWorker() {
  const worker = new Worker(
    'usage-metering',
    async (job: Job) => {
      console.log(`[usage-meter] Starting usage metering, job ${job.id}`);

      const workspaces = await prisma.workspace.findMany({
        where: {
          agentEnabled: true,
        },
        select: { id: true },
      });

      const month = new Date().toISOString().slice(0, 7); // "2026-04"
      let metered = 0;

      for (const workspace of workspaces) {
        try {
          await meterUsage(workspace.id, month);
          metered++;
        } catch (err) {
          console.error(`[usage-meter] Error for workspace ${workspace.id}:`, err);
        }
      }

      return { metered, total: workspaces.length, month };
    },
    {
      connection,
      concurrency: 5,
    }
  );

  worker.on('failed', (job, err) => {
    console.error(`[usage-meter] Job ${job?.id} failed:`, err.message);
  });

  return worker;
}

async function meterUsage(workspaceId: string, month: string) {
  // Calculate the month boundaries
  const [year, monthNum] = month.split('-').map(Number);
  const monthStart = new Date(year, monthNum - 1, 1);
  const monthEnd = new Date(year, monthNum, 0, 23, 59, 59, 999);

  // Aggregate total spend for the month
  const spendAgg = await prisma.metricSnapshot.aggregate({
    where: {
      workspaceId,
      date: { gte: monthStart, lte: monthEnd },
    },
    _sum: {
      spend: true,
      revenue: true,
    },
  });

  const totalSpend = Number(spendAgg._sum.spend ?? 0);
  const totalRevenue = Number(spendAgg._sum.revenue ?? 0);

  // Count variants generated this month
  const variantsGen = await prisma.adVariant.count({
    where: {
      workspaceId,
      createdAt: { gte: monthStart, lte: monthEnd },
    },
  });

  // Upsert usage record
  await prisma.usageRecord.upsert({
    where: { workspaceId_month: { workspaceId, month } },
    create: {
      workspaceId,
      month,
      adSpend: totalSpend,
      revenue: totalRevenue,
      variantsGen,
    },
    update: {
      adSpend: totalSpend,
      revenue: totalRevenue,
      variantsGen,
    },
  });

  // Check if workspace is on SCALE plan and needs usage-based billing
  const subscription = await prisma.subscription.findUnique({
    where: { workspaceId },
    select: { plan: true, stripeCustomerId: true, stripeSubId: true },
  });

  if (subscription?.plan === 'SCALE' && subscription.stripeCustomerId) {
    // Report usage to Stripe for usage-based billing
    // In production: use Stripe Metered Billing API
    try {
      if (process.env.STRIPE_SECRET_KEY) {
        const Stripe = (await import('stripe')).default;
        const stripe = new Stripe(process.env.STRIPE_SECRET_KEY, {
          apiVersion: '2024-06-20' as any,
        });

        // Find the metered subscription item
        if (subscription.stripeSubId) {
          const sub = await stripe.subscriptions.retrieve(subscription.stripeSubId);
          const meteredItem = sub.items.data.find(
            (item) => item.price.recurring?.usage_type === 'metered'
          );

          if (meteredItem) {
            // Report spend in cents
            await stripe.subscriptionItems.createUsageRecord(meteredItem.id, {
              quantity: Math.round(totalSpend * 100),
              timestamp: Math.floor(Date.now() / 1000),
              action: 'set',
            });

            console.log(
              `[usage-meter] Reported $${totalSpend.toFixed(2)} spend to Stripe for ${workspaceId}`
            );
          }
        }
      }
    } catch (err) {
      console.error(`[usage-meter] Stripe reporting failed for ${workspaceId}:`, err);
    }
  }

  console.log(
    `[usage-meter] ${workspaceId} ${month}: $${totalSpend.toFixed(2)} spend, $${totalRevenue.toFixed(2)} revenue, ${variantsGen} variants`
  );
}
