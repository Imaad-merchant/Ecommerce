import { prisma } from '@adpilot/db';
import { requireAuth, apiError, apiSuccess } from '@/lib/api-client';

export async function POST() {
  try {
    const user = await requireAuth();

    // Pause the agent
    await prisma.store.update({
      where: { id: user.storeId },
      data: { agentPaused: true },
    });

    // Pause all active campaigns
    await prisma.campaign.updateMany({
      where: { storeId: user.storeId, status: 'ACTIVE' },
      data: { status: 'PAUSED' },
    });

    await prisma.activityLog.create({
      data: {
        storeId: user.storeId,
        actor: `user:${user.id}`,
        action: 'EMERGENCY_PAUSE',
        severity: 'CRITICAL',
        details: { reason: 'Manual emergency pause by user' },
      },
    });

    return apiSuccess({ paused: true });
  } catch {
    return apiError('Unauthorized', 401);
  }
}
