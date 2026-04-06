import { Worker, Job } from 'bullmq';
import { prisma } from '@adpilot/db';
import { MetaAdsClient, MetaInsightsService } from '@adpilot/services';
import { QUEUE_NAMES, connection } from '../queues';

export function createPerformanceCollectorWorker(): Worker {
  return new Worker(
    QUEUE_NAMES.PERFORMANCE_COLLECTION,
    async (job: Job) => {
      console.log(`[performance-collector] Starting job ${job.id}`);

      const stores = await prisma.store.findMany({
        where: {
          agentEnabled: true,
          metaAccessToken: { not: null },
          metaAdAccountId: { not: null },
        },
      });

      for (const store of stores) {
        try {
          const client = new MetaAdsClient(store.metaAccessToken!, store.metaAdAccountId!);
          const service = new MetaInsightsService(prisma, client);

          // Collect today's metrics (hourly granularity)
          const today = new Date().toISOString().slice(0, 10);
          const stored = await service.fetchAndStore(store.id, {
            since: today,
            until: today,
          });

          // Also update campaign spend tracking
          const campaigns = await prisma.campaign.findMany({
            where: { storeId: store.id, status: 'ACTIVE' },
            include: {
              adSets: {
                include: {
                  ads: {
                    include: {
                      metrics: {
                        where: { date: new Date(today) },
                      },
                    },
                  },
                },
              },
            },
          });

          for (const campaign of campaigns) {
            const todaySpend = campaign.adSets
              .flatMap(as => as.ads)
              .flatMap(ad => ad.metrics)
              .reduce((s, m) => s + Number(m.spend), 0);

            await prisma.campaign.update({
              where: { id: campaign.id },
              data: { spendToday: todaySpend },
            });
          }
        } catch (err) {
          console.error(`[performance-collector] Failed for store ${store.id}:`, err);
        }
      }
    },
    {
      connection,
      concurrency: 2,
    },
  );
}
