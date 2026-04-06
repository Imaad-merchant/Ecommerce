/**
 * Worker Bootstrap
 *
 * Creates all BullMQ workers, sets up schedulers, and handles graceful shutdown.
 * Run with: tsx watch src/workers/index.ts
 */

import { setupSchedules, schedulers, connection } from './queues';
import { createShopifySyncWorker } from './shopify-sync.worker';
import { createMetaInsightsWorker } from './meta-insights.worker';
import { createBanditWorker } from './bandit.worker';
import { createFatigueWorker } from './fatigue.worker';
import { createAnomalyWorker } from './anomaly.worker';
import { createDailyDigestWorker } from './daily-digest.worker';
import { createUsageMeterWorker } from './usage-meter.worker';

async function main() {
  console.log('[Workers] Starting ADLOOP worker processes...');

  // Create all workers
  const workers = [
    createShopifySyncWorker(),
    createMetaInsightsWorker(),
    createBanditWorker(),
    createFatigueWorker(),
    createAnomalyWorker(),
    createDailyDigestWorker(),
    createUsageMeterWorker(),
  ];

  // Setup recurring schedules
  await setupSchedules();

  console.log(`[Workers] ${workers.length} workers started, ${schedulers.length} schedulers active`);

  // ── Graceful Shutdown ──────────────────────────────────────
  let isShuttingDown = false;

  async function shutdown(signal: string) {
    if (isShuttingDown) return;
    isShuttingDown = true;

    console.log(`\n[Workers] Received ${signal}, shutting down gracefully...`);

    // Close all workers (waits for current jobs to finish)
    const closePromises = workers.map(async (worker) => {
      try {
        await worker.close();
        console.log(`[Workers] ${worker.name} stopped`);
      } catch (err) {
        console.error(`[Workers] Error stopping ${worker.name}:`, err);
      }
    });

    // Close schedulers
    const schedulerPromises = schedulers.map(async (scheduler) => {
      try {
        await scheduler.close();
      } catch (err) {
        console.error('[Workers] Error stopping scheduler:', err);
      }
    });

    await Promise.all([...closePromises, ...schedulerPromises]);

    // Close Redis connection
    try {
      connection.disconnect();
    } catch {
      // ignore
    }

    console.log('[Workers] All workers stopped. Exiting.');
    process.exit(0);
  }

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));

  // Keep the process alive
  process.on('uncaughtException', (err) => {
    console.error('[Workers] Uncaught exception:', err);
    // Don't exit - let BullMQ handle retries
  });

  process.on('unhandledRejection', (reason) => {
    console.error('[Workers] Unhandled rejection:', reason);
  });
}

main().catch((err) => {
  console.error('[Workers] Fatal startup error:', err);
  process.exit(1);
});
