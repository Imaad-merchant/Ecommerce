import { prisma } from '@adpilot/db';
import { requireAuth, apiError, apiSuccess } from '@/lib/api-client';

export async function GET() {
  try {
    const user = await requireAuth();

    const store = await prisma.store.findUniqueOrThrow({
      where: { id: user.storeId },
      include: { guardrail: true, agentConfigs: true },
    });

    // Get latest activity logs
    const recentActivity = await prisma.activityLog.findMany({
      where: { storeId: user.storeId },
      orderBy: { createdAt: 'desc' },
      take: 5,
    });

    // Get counts
    const [activeCampaigns, activeAds, totalVariations, recentAnomalies] = await Promise.all([
      prisma.campaign.count({ where: { storeId: user.storeId, status: 'ACTIVE' } }),
      prisma.ad.count({ where: { adSet: { campaign: { storeId: user.storeId } }, status: 'ACTIVE' } }),
      prisma.adVariation.count({ where: { product: { storeId: user.storeId } } }),
      prisma.activityLog.count({
        where: {
          storeId: user.storeId,
          action: { startsWith: 'ANOMALY_' },
          createdAt: { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) },
        },
      }),
    ]);

    // Find last optimization time
    const lastOptimization = await prisma.activityLog.findFirst({
      where: { storeId: user.storeId, action: 'OPTIMIZATION_CYCLE_COMPLETE' },
      orderBy: { createdAt: 'desc' },
    });

    const lastGeneration = await prisma.activityLog.findFirst({
      where: { storeId: user.storeId, action: 'BATCH_GENERATION_COMPLETE' },
      orderBy: { createdAt: 'desc' },
    });

    return apiSuccess({
      agentEnabled: store.agentEnabled,
      agentPaused: store.agentPaused,
      shopifyConnected: !!store.shopifyAccessToken,
      metaConnected: !!store.metaAccessToken,
      activeCampaigns,
      activeAds,
      totalVariations,
      recentAnomalies,
      lastOptimization: lastOptimization?.createdAt || null,
      lastGeneration: lastGeneration?.createdAt || null,
      guardrails: store.guardrail,
      recentActivity,
    });
  } catch {
    return apiError('Unauthorized', 401);
  }
}
