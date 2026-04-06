import { Queue, QueueScheduler } from 'bullmq';
import IORedis from 'ioredis';

// ── Redis Connection ──────────────────────────────────────────
const connection = new IORedis(process.env.REDIS_URL!, {
  maxRetriesPerRequest: null, // BullMQ requirement
  enableReadyCheck: false,
});

// ── Queue Definitions ─────────────────────────────────────────

export const shopifySyncQueue = new Queue('shopify-sync', {
  connection,
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: 'exponential', delay: 5000 },
    removeOnComplete: { count: 100 },
    removeOnFail: { count: 500 },
  },
});

export const metaInsightsQueue = new Queue('meta-insights', {
  connection,
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: 'exponential', delay: 5000 },
    removeOnComplete: { count: 100 },
    removeOnFail: { count: 500 },
  },
});

export const banditAllocationQueue = new Queue('bandit-allocation', {
  connection,
  defaultJobOptions: {
    attempts: 2,
    backoff: { type: 'exponential', delay: 10000 },
    removeOnComplete: { count: 50 },
    removeOnFail: { count: 200 },
  },
});

export const fatigueDetectionQueue = new Queue('fatigue-detection', {
  connection,
  defaultJobOptions: {
    attempts: 2,
    backoff: { type: 'exponential', delay: 10000 },
    removeOnComplete: { count: 50 },
    removeOnFail: { count: 100 },
  },
});

export const productCatalogSyncQueue = new Queue('product-catalog-sync', {
  connection,
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: 'exponential', delay: 30000 },
    removeOnComplete: { count: 30 },
    removeOnFail: { count: 100 },
  },
});

export const copyRefreshQueue = new Queue('copy-refresh', {
  connection,
  defaultJobOptions: {
    attempts: 2,
    backoff: { type: 'exponential', delay: 5000 },
    removeOnComplete: { count: 100 },
    removeOnFail: { count: 200 },
  },
});

export const dailyDigestQueue = new Queue('daily-digest', {
  connection,
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: 'exponential', delay: 60000 },
    removeOnComplete: { count: 30 },
    removeOnFail: { count: 30 },
  },
});

export const anomalyDetectionQueue = new Queue('anomaly-detection', {
  connection,
  defaultJobOptions: {
    attempts: 2,
    backoff: { type: 'exponential', delay: 5000 },
    removeOnComplete: { count: 200 },
    removeOnFail: { count: 500 },
  },
});

export const usageMeteringQueue = new Queue('usage-metering', {
  connection,
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: 'exponential', delay: 10000 },
    removeOnComplete: { count: 50 },
    removeOnFail: { count: 100 },
  },
});

// ── Schedulers (required for delayed/repeating jobs in BullMQ) ─
export const schedulers = [
  new QueueScheduler('shopify-sync', { connection }),
  new QueueScheduler('meta-insights', { connection }),
  new QueueScheduler('bandit-allocation', { connection }),
  new QueueScheduler('fatigue-detection', { connection }),
  new QueueScheduler('product-catalog-sync', { connection }),
  new QueueScheduler('copy-refresh', { connection }),
  new QueueScheduler('daily-digest', { connection }),
  new QueueScheduler('anomaly-detection', { connection }),
  new QueueScheduler('usage-metering', { connection }),
];

// ── Schedule Setup ────────────────────────────────────────────
// Call this once on worker startup to register repeating jobs.

export async function setupSchedules() {
  // shopify-sync: every 15 minutes
  await shopifySyncQueue.add(
    'sync-all',
    {},
    { repeat: { every: 15 * 60 * 1000 } }
  );

  // meta-insights: every 15 minutes (Task 23)
  await metaInsightsQueue.add(
    'fetch-insights',
    {},
    { repeat: { every: 15 * 60 * 1000 } }
  );

  // bandit-allocation: every 60 minutes (Task 44)
  await banditAllocationQueue.add(
    'allocate',
    {},
    { repeat: { every: 60 * 60 * 1000 } }
  );

  // fatigue-detection: every 6 hours
  await fatigueDetectionQueue.add(
    'detect',
    {},
    { repeat: { every: 6 * 60 * 60 * 1000 } }
  );

  // product-catalog-sync: daily at 2am (Task 20)
  await productCatalogSyncQueue.add(
    'sync-catalog',
    {},
    { repeat: { pattern: '0 2 * * *' } }
  );

  // daily-digest: daily at 8am (Task 100)
  await dailyDigestQueue.add(
    'send-digest',
    {},
    { repeat: { pattern: '0 8 * * *' } }
  );

  // anomaly-detection: every 15 minutes (Task 94)
  await anomalyDetectionQueue.add(
    'check-anomalies',
    {},
    { repeat: { every: 15 * 60 * 1000 } }
  );

  // usage-metering: hourly (Task 10)
  await usageMeteringQueue.add(
    'meter-usage',
    {},
    { repeat: { every: 60 * 60 * 1000 } }
  );

  console.log('[Queues] All schedules registered');
}

export { connection };
