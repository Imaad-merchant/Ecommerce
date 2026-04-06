import { Worker, Job } from 'bullmq';
import { prisma } from '@adpilot/db';
import { MetaAdsClient, MetaInsightsService } from '@adpilot/services';
import { QUEUE_NAMES, connection } from '../queues';

export function createMetaSyncWorker(): Worker {
  return new Worker(
    QUEUE_NAMES.META_SYNC,
    async (job: Job) => {
      console.log(`[meta-sync] Starting job ${job.id}`);

      const stores = await prisma.store.findMany({
        where: {
          agentEnabled: true,
          agentPaused: false,
          metaAccessToken: { not: null },
          metaAdAccountId: { not: null },
        },
      });

      for (const store of stores) {
        try {
          const client = new MetaAdsClient(store.metaAccessToken!, store.metaAdAccountId!);
          const insightsService = new MetaInsightsService(prisma, client);

          // Fetch trailing 48 hours to capture delayed conversions
          const until = new Date();
          const since = new Date(until.getTime() - 48 * 60 * 60 * 1000);

          const stored = await insightsService.fetchAndStore(store.id, {
            since: since.toISOString().slice(0, 10),
            until: until.toISOString().slice(0, 10),
          });

          await prisma.activityLog.create({
            data: {
              storeId: store.id,
              actor: 'system',
              action: 'META_SYNC_COMPLETE',
              severity: 'DEBUG',
              details: { metricsStored: stored },
            },
          });
        } catch (err) {
          console.error(`[meta-sync] Failed for store ${store.id}:`, err);
          await prisma.activityLog.create({
            data: {
              storeId: store.id,
              actor: 'system',
              action: 'META_SYNC_ERROR',
              severity: 'ERROR',
              details: { error: (err as Error).message },
            },
          });
        }
      }
    },
    {
      connection,
      concurrency: 2,
    },
  );
}
