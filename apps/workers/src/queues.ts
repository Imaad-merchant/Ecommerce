import { Queue } from 'bullmq';
import IORedis from 'ioredis';

const connection = new IORedis(process.env.REDIS_URL || 'redis://localhost:6379', {
  maxRetriesPerRequest: null,
});

export const QUEUE_NAMES = {
  SHOPIFY_SYNC: 'shopify-sync',
  META_SYNC: 'meta-sync',
  AD_GENERATION: 'ad-generation',
  BUDGET_OPTIMIZATION: 'budget-optimization',
  PERFORMANCE_COLLECTION: 'performance-collection',
  ANOMALY_DETECTION: 'anomaly-detection',
} as const;

export const shopifySyncQueue = new Queue(QUEUE_NAMES.SHOPIFY_SYNC, { connection });
export const metaSyncQueue = new Queue(QUEUE_NAMES.META_SYNC, { connection });
export const adGenerationQueue = new Queue(QUEUE_NAMES.AD_GENERATION, { connection });
export const budgetOptimizationQueue = new Queue(QUEUE_NAMES.BUDGET_OPTIMIZATION, { connection });
export const performanceCollectionQueue = new Queue(QUEUE_NAMES.PERFORMANCE_COLLECTION, { connection });
export const anomalyDetectionQueue = new Queue(QUEUE_NAMES.ANOMALY_DETECTION, { connection });

export { connection };
