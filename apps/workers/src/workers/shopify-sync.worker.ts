import { Worker, Job } from 'bullmq';
import { prisma } from '@adpilot/db';
import { ShopifyClient, ShopifyProductSync, ShopifyOrderSync } from '@adpilot/services';
import { QUEUE_NAMES, connection } from '../queues';

export function createShopifySyncWorker(): Worker {
  return new Worker(
    QUEUE_NAMES.SHOPIFY_SYNC,
    async (job: Job) => {
      console.log(`[shopify-sync] Starting job ${job.id}`);

      const stores = await prisma.store.findMany({
        where: {
          agentEnabled: true,
          agentPaused: false,
          shopifyAccessToken: { not: null },
        },
      });

      const results: Record<string, { products: number; orders: number; errors: number }> = {};

      for (const store of stores) {
        try {
          const client = new ShopifyClient(store.shopifyDomain, store.shopifyAccessToken!);
          const productSync = new ShopifyProductSync(prisma, client);
          const orderSync = new ShopifyOrderSync(prisma, client);

          // Sync products
          const productResult = await productSync.syncAll(store.id);

          // Sync orders from last 24 hours
          const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
          const orderResult = await orderSync.syncSince(store.id, since);

          results[store.id] = {
            products: productResult.synced,
            orders: orderResult.synced,
            errors: productResult.errors + orderResult.errors,
          };

          await prisma.activityLog.create({
            data: {
              storeId: store.id,
              actor: 'system',
              action: 'SHOPIFY_SYNC_COMPLETE',
              severity: 'DEBUG',
              details: results[store.id],
            },
          });
        } catch (err) {
          console.error(`[shopify-sync] Failed for store ${store.id}:`, err);
          await prisma.activityLog.create({
            data: {
              storeId: store.id,
              actor: 'system',
              action: 'SHOPIFY_SYNC_ERROR',
              severity: 'ERROR',
              details: { error: (err as Error).message },
            },
          });
        }
      }

      return results;
    },
    {
      connection,
      concurrency: 2,
      limiter: { max: 4, duration: 60000 },
    },
  );
}
