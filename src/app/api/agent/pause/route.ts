import { NextRequest } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/db';
import { redis } from '@/lib/redis';
import { requireWorkspace, apiSuccess, apiError } from '@/lib/api';

const PauseSchema = z.object({
  activate: z.boolean(), // true = activate kill switch, false = deactivate
  reason: z.string().optional(),
});

// ── POST /api/agent/pause ──────────────────────────────────────
// Task 95: Emergency kill switch - pauses ALL agent actions for the workspace
export async function POST(req: NextRequest) {
  try {
    const session = await requireWorkspace();
    const body = await req.json();
    const parsed = PauseSchema.safeParse(body);

    if (!parsed.success) {
      return apiError('Validation failed', 400, { issues: parsed.error.issues });
    }

    const { activate, reason } = parsed.data;
    const workspaceId = session.user.workspaceId;

    // Update workspace agent state
    await prisma.workspace.update({
      where: { id: workspaceId },
      data: { agentPaused: activate },
    });

    // Update or create budget config with kill switch state
    await prisma.budgetConfig.upsert({
      where: { workspaceId },
      create: {
        workspaceId,
        killSwitchActive: activate,
        killSwitchActivatedAt: activate ? new Date() : null,
      },
      update: {
        killSwitchActive: activate,
        killSwitchActivatedAt: activate ? new Date() : null,
      },
    });

    if (activate) {
      // Pause all active campaigns
      const activeCampaigns = await prisma.campaign.findMany({
        where: { workspaceId, status: 'ACTIVE' },
        select: { id: true, name: true },
      });

      if (activeCampaigns.length > 0) {
        await prisma.campaign.updateMany({
          where: { workspaceId, status: 'ACTIVE' },
          data: { status: 'PAUSED' },
        });
      }

      // Set Redis flag so workers skip this workspace
      await redis.set(`killswitch:${workspaceId}`, '1');

      // Log the kill switch activation as a critical decision
      await prisma.agentDecision.create({
        data: {
          workspaceId,
          decisionType: 'CAMPAIGN_PAUSED',
          severity: 'CRITICAL',
          entityType: 'Workspace',
          entityId: workspaceId,
          reason: `Kill switch activated by ${session.user.email}. ${reason || 'No reason provided'}. ${activeCampaigns.length} campaigns paused.`,
          detailsJson: {
            pausedCampaigns: activeCampaigns.map((c) => ({ id: c.id, name: c.name })),
            activatedBy: session.user.id,
            reason,
          },
        },
      });

      await prisma.activityLog.create({
        data: {
          workspaceId,
          actor: session.user.id,
          action: 'agent.kill_switch_activated',
          severity: 'CRITICAL',
          details: { reason, campaignsPaused: activeCampaigns.length },
        },
      });
    } else {
      // Deactivate kill switch
      await redis.del(`killswitch:${workspaceId}`);

      await prisma.activityLog.create({
        data: {
          workspaceId,
          actor: session.user.id,
          action: 'agent.kill_switch_deactivated',
          severity: 'WARNING',
          details: { reason },
        },
      });
    }

    return apiSuccess({
      killSwitchActive: activate,
      message: activate
        ? 'Kill switch activated. All campaigns paused. Agent actions suspended.'
        : 'Kill switch deactivated. You may now resume campaigns manually.',
    });
  } catch (err) {
    if (err instanceof Response || (err && typeof err === 'object' && 'status' in err)) return err as Response;
    console.error('[POST /api/agent/pause]', err);
    return apiError('Failed to toggle kill switch', 500);
  }
}
