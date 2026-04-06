import { NextRequest } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/db';
import { requireWorkspace, apiSuccess, apiError } from '@/lib/api';

const ApproveSchema = z.object({
  decisionId: z.string().min(1),
  action: z.enum(['approve', 'reject']),
  comment: z.string().optional(),
});

// ── POST /api/agent/approve ────────────────────────────────────
// Task 97: Approve or reject a pending agent decision
export async function POST(req: NextRequest) {
  try {
    const session = await requireWorkspace();
    const body = await req.json();
    const parsed = ApproveSchema.safeParse(body);

    if (!parsed.success) {
      return apiError('Validation failed', 400, { issues: parsed.error.issues });
    }

    const { decisionId, action, comment } = parsed.data;
    const workspaceId = session.user.workspaceId;

    // Fetch the decision
    const decision = await prisma.agentDecision.findFirst({
      where: { id: decisionId, workspaceId },
    });

    if (!decision) {
      return apiError('Decision not found', 404);
    }

    if (!decision.requiresApproval) {
      return apiError('This decision does not require approval', 400);
    }

    if (decision.approvalStatus !== 'PENDING') {
      return apiError(`Decision already ${decision.approvalStatus}`, 400);
    }

    const newStatus = action === 'approve' ? 'APPROVED' : 'REJECTED';

    // Update the decision
    const updatedDecision = await prisma.agentDecision.update({
      where: { id: decisionId },
      data: {
        approvalStatus: newStatus,
        approvedBy: session.user.id,
        approvedAt: new Date(),
      },
    });

    // Create the approval request record
    await prisma.approvalRequest.create({
      data: {
        decisionId,
        approverId: session.user.id,
        status: newStatus,
        comment: comment || null,
        resolvedAt: new Date(),
      },
    });

    // If approved, execute the pending action
    if (action === 'approve' && decision.detailsJson) {
      await executeApprovedAction(decision);
    }

    await prisma.activityLog.create({
      data: {
        workspaceId,
        actor: session.user.id,
        action: `decision.${action}d`,
        entityType: 'AgentDecision',
        entityId: decisionId,
        details: { decisionType: decision.decisionType, comment },
      },
    });

    return apiSuccess({
      decision: updatedDecision,
      message: `Decision ${action}d successfully`,
    });
  } catch (err) {
    if (err instanceof Response || (err && typeof err === 'object' && 'status' in err)) return err as Response;
    console.error('[POST /api/agent/approve]', err);
    return apiError('Failed to process approval', 500);
  }
}

/**
 * Execute the agent action after approval.
 * The specific action depends on the decision type.
 */
async function executeApprovedAction(decision: {
  decisionType: string;
  entityType: string;
  entityId: string;
  detailsJson: unknown;
}) {
  const details = decision.detailsJson as Record<string, unknown>;

  switch (decision.decisionType) {
    case 'BUDGET_REALLOCATED':
      if (details.newBudgetShare !== undefined && decision.entityType === 'AdVariant') {
        await prisma.adVariant.update({
          where: { id: decision.entityId },
          data: { budgetShare: details.newBudgetShare as number },
        });
      }
      break;

    case 'VARIANT_PAUSED':
      await prisma.adVariant.update({
        where: { id: decision.entityId },
        data: { status: 'PAUSED' },
      });
      break;

    case 'VARIANT_KILLED':
      await prisma.adVariant.update({
        where: { id: decision.entityId },
        data: { status: 'KILLED' },
      });
      break;

    case 'VARIANT_WINNER':
      await prisma.adVariant.update({
        where: { id: decision.entityId },
        data: { status: 'WINNER', isWinner: true },
      });
      break;

    case 'CAMPAIGN_PAUSED':
      await prisma.campaign.update({
        where: { id: decision.entityId },
        data: { status: 'PAUSED' },
      });
      break;

    default:
      console.warn(`[approve] No executor for decision type: ${decision.decisionType}`);
  }
}
