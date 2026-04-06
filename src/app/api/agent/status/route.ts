import { prisma } from '@/lib/db';
import { redis } from '@/lib/redis';
import { requireWorkspace, apiSuccess, apiError } from '@/lib/api';

// ── GET /api/agent/status ──────────────────────────────────────
// Task 98: Agent health check - sync times, queue depth, active variants, errors, bandit state
export async function GET() {
  try {
    const session = await requireWorkspace();
    const workspaceId = session.user.workspaceId;

    // Fetch budget config for kill switch state
    const budgetConfig = await prisma.budgetConfig.findUnique({
      where: { workspaceId },
    });

    // Active variants count
    const activeVariants = await prisma.adVariant.count({
      where: { workspaceId, status: 'ACTIVE' },
    });

    const winnerVariants = await prisma.adVariant.count({
      where: { workspaceId, status: 'WINNER' },
    });

    const pendingApprovals = await prisma.agentDecision.count({
      where: { workspaceId, approvalStatus: 'PENDING', requiresApproval: true },
    });

    // Recent errors (last 24h)
    const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const recentErrors = await prisma.agentDecision.findMany({
      where: {
        workspaceId,
        severity: { in: ['ERROR', 'CRITICAL'] },
        createdAt: { gte: twentyFourHoursAgo },
      },
      orderBy: { createdAt: 'desc' },
      take: 10,
      select: {
        id: true,
        decisionType: true,
        severity: true,
        reason: true,
        createdAt: true,
      },
    });

    // Last sync times from Redis
    const [lastShopifySync, lastMetaSync, lastBanditRun, lastFatigueCheck] =
      await Promise.all([
        redis.get(`sync:shopify:${workspaceId}:lastRun`),
        redis.get(`sync:meta:${workspaceId}:lastRun`),
        redis.get(`bandit:${workspaceId}:lastRun`),
        redis.get(`fatigue:${workspaceId}:lastRun`),
      ]);

    // Queue depths from Redis
    const [shopifyQueueLen, metaQueueLen, banditQueueLen] = await Promise.all([
      redis.llen('bull:shopify-sync:wait').catch(() => 0),
      redis.llen('bull:meta-insights:wait').catch(() => 0),
      redis.llen('bull:bandit-allocation:wait').catch(() => 0),
    ]);

    // Bandit state: top 5 variants by budget share
    const topVariants = await prisma.adVariant.findMany({
      where: { workspaceId, status: 'ACTIVE', budgetShare: { not: null } },
      orderBy: { budgetShare: 'desc' },
      take: 5,
      select: {
        id: true,
        headline: true,
        angle: true,
        budgetShare: true,
        alphaParam: true,
        betaParam: true,
        roas: true,
        impressions: true,
        spend: true,
        revenue: true,
      },
    });

    // Today's total spend
    const workspace = await prisma.workspace.findUnique({
      where: { id: workspaceId },
      select: { agentEnabled: true, agentPaused: true, approvalMode: true },
    });

    return apiSuccess({
      agent: {
        enabled: workspace?.agentEnabled ?? false,
        paused: workspace?.agentPaused ?? false,
        approvalMode: workspace?.approvalMode ?? false,
        killSwitchActive: budgetConfig?.killSwitchActive ?? false,
        killSwitchActivatedAt: budgetConfig?.killSwitchActivatedAt ?? null,
      },
      variants: {
        active: activeVariants,
        winners: winnerVariants,
        pendingApprovals,
      },
      syncTimes: {
        shopify: lastShopifySync ? new Date(lastShopifySync) : null,
        meta: lastMetaSync ? new Date(lastMetaSync) : null,
        bandit: lastBanditRun ? new Date(lastBanditRun) : null,
        fatigue: lastFatigueCheck ? new Date(lastFatigueCheck) : null,
      },
      queueDepth: {
        shopifySync: shopifyQueueLen,
        metaInsights: metaQueueLen,
        banditAllocation: banditQueueLen,
      },
      banditState: {
        topVariants: topVariants.map((v) => ({
          ...v,
          roas:
            v.spend && Number(v.spend) > 0
              ? Number(v.revenue) / Number(v.spend)
              : null,
        })),
      },
      recentErrors,
    });
  } catch (err) {
    if (err instanceof Response || (err && typeof err === 'object' && 'status' in err)) return err as Response;
    console.error('[GET /api/agent/status]', err);
    return apiError('Failed to fetch agent status', 500);
  }
}
