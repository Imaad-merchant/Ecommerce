import { Worker, Job } from 'bullmq';
import { prisma } from '@adpilot/db';
import { BudgetAllocator, RulesEngine, AnomalyDetector } from '@adpilot/services';
import { QUEUE_NAMES, connection } from '../queues';

export function createBudgetOptimizerWorker(): Worker {
  return new Worker(
    QUEUE_NAMES.BUDGET_OPTIMIZATION,
    async (job: Job) => {
      console.log(`[budget-optimizer] Starting job ${job.id}`);

      const stores = await prisma.store.findMany({
        where: {
          agentEnabled: true,
          agentPaused: false,
          metaAccessToken: { not: null },
        },
      });

      for (const store of stores) {
        try {
          // Step 1: Run rules engine first (pre-filter)
          const rulesEngine = new RulesEngine(prisma);
          const ruleResults = await rulesEngine.evaluate(store.id);
          const triggeredRules = ruleResults.filter(r => r.triggered);

          if (triggeredRules.length > 0) {
            await rulesEngine.applyActions(store.id, triggeredRules);
            console.log(`[budget-optimizer] Applied ${triggeredRules.length} rules for store ${store.id}`);
          }

          // Step 2: Check for kill switch activation
          const killSwitch = triggeredRules.find(r => r.action === 'KILL_SWITCH');
          if (killSwitch) {
            console.log(`[budget-optimizer] Kill switch activated for store ${store.id}, skipping optimization`);
            continue;
          }

          // Step 3: Run budget optimization
          const agentConfig = await prisma.agentConfig.findUnique({
            where: { storeId: store.id },
          });

          const scoringWeights = agentConfig?.scoringWeights as Record<string, number> | undefined;
          const allocator = new BudgetAllocator(prisma, scoringWeights);
          const result = await allocator.optimize(store.id);

          console.log(
            `[budget-optimizer] Store ${store.id}: ${result.applied.length} applied, ` +
            `${result.blocked.length} blocked, ${result.pendingApproval.length} pending approval`
          );

          await prisma.activityLog.create({
            data: {
              storeId: store.id,
              actor: 'optimizer',
              action: 'OPTIMIZATION_CYCLE_COMPLETE',
              severity: 'INFO',
              details: {
                rulesTriggered: triggeredRules.length,
                proposalsGenerated: result.proposals.length,
                applied: result.applied.length,
                blocked: result.blocked.length,
                pendingApproval: result.pendingApproval.length,
                totalBudgetBefore: result.totalBudgetBefore,
                totalBudgetAfter: result.totalBudgetAfter,
              },
            },
          });
        } catch (err) {
          console.error(`[budget-optimizer] Failed for store ${store.id}:`, err);
          await prisma.activityLog.create({
            data: {
              storeId: store.id,
              actor: 'optimizer',
              action: 'OPTIMIZATION_ERROR',
              severity: 'ERROR',
              details: { error: (err as Error).message },
            },
          });
        }
      }
    },
    {
      connection,
      concurrency: 1,
    },
  );
}
