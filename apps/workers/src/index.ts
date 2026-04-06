import { setupScheduler } from './scheduler';
import { createShopifySyncWorker } from './workers/shopify-sync.worker';
import { createMetaSyncWorker } from './workers/meta-sync.worker';
import { createAdGenerationWorker } from './workers/ad-generation.worker';
import { createBudgetOptimizerWorker } from './workers/budget-optimizer.worker';
import { createAnomalyDetectorWorker } from './workers/anomaly-detector.worker';
import { createPerformanceCollectorWorker } from './workers/performance-collector.worker';
import { connection } from './queues';

const workers: ReturnType<typeof createShopifySyncWorker>[] = [];

async function start(): Promise<void> {
  console.log('=== AdPilot Workers Starting ===');
  console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
  console.log(`Redis: ${process.env.REDIS_URL || 'redis://localhost:6379'}`);

  // Create all workers
  workers.push(
    createShopifySyncWorker(),
    createMetaSyncWorker(),
    createAdGenerationWorker(),
    createBudgetOptimizerWorker(),
    createAnomalyDetectorWorker(),
    createPerformanceCollectorWorker(),
  );

  // Setup recurring job schedules
  await setupScheduler();

  console.log(`${workers.length} workers started.`);
  console.log('=== AdPilot Workers Ready ===');
}

async function shutdown(): Promise<void> {
  console.log('\nGraceful shutdown initiated...');

  // Close all workers (waits for in-progress jobs, 30s timeout)
  const closePromises = workers.map(w =>
    Promise.race([
      w.close(),
      new Promise<void>(resolve => setTimeout(resolve, 30000)),
    ])
  );

  await Promise.all(closePromises);
  await connection.quit();

  console.log('All workers shut down cleanly.');
  process.exit(0);
}

// Handle signals
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

start().catch(err => {
  console.error('Failed to start workers:', err);
  process.exit(1);
});
