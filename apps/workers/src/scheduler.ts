import {
  shopifySyncQueue,
  metaSyncQueue,
  adGenerationQueue,
  budgetOptimizationQueue,
  performanceCollectionQueue,
  anomalyDetectionQueue,
} from './queues';

export async function setupScheduler(): Promise<void> {
  console.log('Setting up job schedules...');

  // Shopify product & order sync - every 15 minutes
  await shopifySyncQueue.upsertJobScheduler(
    'shopify-sync-scheduler',
    { pattern: '*/15 * * * *' },
    { name: 'sync-all-stores', data: {} },
  );

  // Meta insights sync - every 30 minutes
  await metaSyncQueue.upsertJobScheduler(
    'meta-sync-scheduler',
    { pattern: '*/30 * * * *' },
    { name: 'sync-all-insights', data: {} },
  );

  // Ad generation - daily at 6 AM
  await adGenerationQueue.upsertJobScheduler(
    'ad-generation-scheduler',
    { pattern: '0 6 * * *' },
    { name: 'daily-generation', data: {} },
  );

  // Budget optimization - every 4 hours
  await budgetOptimizationQueue.upsertJobScheduler(
    'budget-optimization-scheduler',
    { pattern: '0 */4 * * *' },
    { name: 'optimize-all-stores', data: {} },
  );

  // Hourly performance collection
  await performanceCollectionQueue.upsertJobScheduler(
    'performance-collection-scheduler',
    { pattern: '0 * * * *' },
    { name: 'collect-all-stores', data: {} },
  );

  // Anomaly detection - every 15 minutes
  await anomalyDetectionQueue.upsertJobScheduler(
    'anomaly-detection-scheduler',
    { pattern: '*/15 * * * *' },
    { name: 'detect-all-stores', data: {} },
  );

  console.log('All job schedules configured.');
}
