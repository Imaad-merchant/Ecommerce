import { Worker, Job } from 'bullmq';
import { prisma } from '@adpilot/db';
import { AnomalyDetector } from '@adpilot/services';
import { QUEUE_NAMES, connection } from '../queues';

export function createAnomalyDetectorWorker(): Worker {
  return new Worker(
    QUEUE_NAMES.ANOMALY_DETECTION,
    async (job: Job) => {
      console.log(`[anomaly-detector] Starting job ${job.id}`);

      const stores = await prisma.store.findMany({
        where: {
          agentEnabled: true,
          metaAccessToken: { not: null },
        },
      });

      for (const store of stores) {
        try {
          const detector = new AnomalyDetector(prisma);
          const alerts = await detector.detect(store.id);

          if (alerts.length > 0) {
            const critical = alerts.filter(a => a.severity === 'critical');
            const warnings = alerts.filter(a => a.severity === 'warning');

            console.log(
              `[anomaly-detector] Store ${store.id}: ${critical.length} critical, ${warnings.length} warnings`
            );
          }
        } catch (err) {
          console.error(`[anomaly-detector] Failed for store ${store.id}:`, err);
        }
      }
    },
    {
      connection,
      concurrency: 2,
    },
  );
}
