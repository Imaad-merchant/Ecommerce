import { Worker, Job } from 'bullmq';
import { prisma } from '@adpilot/db';
import { AIClient, AdCopyGenerator, CreativeStrategyEngine } from '@adpilot/services';
import { QUEUE_NAMES, connection } from '../queues';

export function createAdGenerationWorker(): Worker {
  return new Worker(
    QUEUE_NAMES.AD_GENERATION,
    async (job: Job) => {
      console.log(`[ad-generation] Starting job ${job.id}`);

      const apiKey = process.env.ANTHROPIC_API_KEY;
      if (!apiKey) {
        console.error('[ad-generation] Missing ANTHROPIC_API_KEY');
        return;
      }

      const stores = await prisma.store.findMany({
        where: {
          agentEnabled: true,
          agentPaused: false,
        },
      });

      for (const store of stores) {
        try {
          const aiClient = new AIClient(apiKey);
          const generator = new AdCopyGenerator(prisma, aiClient);
          const strategist = new CreativeStrategyEngine(prisma, aiClient);

          // First, get AI strategy recommendations
          const strategies = await strategist.proposeStrategy(store.id);

          // Then generate variations
          const result = await generator.generateBatch(store.id, {
            maxProducts: 10,
          });

          await prisma.activityLog.create({
            data: {
              storeId: store.id,
              actor: 'agent',
              action: 'BATCH_GENERATION_COMPLETE',
              severity: 'INFO',
              details: {
                totalGenerated: result.totalGenerated,
                productsProcessed: result.products,
                strategiesProposed: strategies.length,
              },
            },
          });
        } catch (err) {
          console.error(`[ad-generation] Failed for store ${store.id}:`, err);
          await prisma.activityLog.create({
            data: {
              storeId: store.id,
              actor: 'agent',
              action: 'BATCH_GENERATION_ERROR',
              severity: 'ERROR',
              details: { error: (err as Error).message },
            },
          });
        }
      }
    },
    {
      connection,
      concurrency: 1, // AI generation is rate-limited, serialize
    },
  );
}
