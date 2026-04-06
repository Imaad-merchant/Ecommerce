import { NextRequest } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/db';
import { requireWorkspace, apiSuccess, apiError } from '@/lib/api';

type RouteContext = { params: { id: string } };

// ── GET /api/campaigns/[id] ────────────────────────────────────
export async function GET(_req: NextRequest, { params }: RouteContext) {
  try {
    const session = await requireWorkspace();

    const campaign = await prisma.campaign.findFirst({
      where: {
        id: params.id,
        workspaceId: session.user.workspaceId,
      },
      include: {
        adSets: {
          include: {
            ads: {
              include: {
                variant: true,
                metrics: {
                  orderBy: { date: 'desc' },
                  take: 7,
                },
              },
            },
            audience: true,
          },
        },
      },
    });

    if (!campaign) {
      return apiError('Campaign not found', 404);
    }

    return apiSuccess(campaign);
  } catch (err) {
    if (err instanceof Response || (err && typeof err === 'object' && 'status' in err)) return err as Response;
    console.error('[GET /api/campaigns/[id]]', err);
    return apiError('Failed to fetch campaign', 500);
  }
}

// ── PATCH /api/campaigns/[id] ──────────────────────────────────

const UpdateCampaignSchema = z.object({
  name: z.string().min(1).max(255).optional(),
  status: z.enum(['DRAFT', 'ACTIVE', 'PAUSED', 'COMPLETED']).optional(),
  dailyBudget: z.number().positive().optional(),
  lifetimeBudget: z.number().positive().nullable().optional(),
  daypartingEnabled: z.boolean().optional(),
  daypartingSchedule: z.record(z.string(), z.array(z.number())).optional(),
  startDate: z.string().datetime().nullable().optional(),
  endDate: z.string().datetime().nullable().optional(),
});

export async function PATCH(req: NextRequest, { params }: RouteContext) {
  try {
    const session = await requireWorkspace();
    const body = await req.json();
    const parsed = UpdateCampaignSchema.safeParse(body);

    if (!parsed.success) {
      return apiError('Validation failed', 400, { issues: parsed.error.issues });
    }

    // Verify ownership
    const existing = await prisma.campaign.findFirst({
      where: { id: params.id, workspaceId: session.user.workspaceId },
    });

    if (!existing) {
      return apiError('Campaign not found', 404);
    }

    const data = parsed.data;
    const campaign = await prisma.campaign.update({
      where: { id: params.id },
      data: {
        ...(data.name !== undefined && { name: data.name }),
        ...(data.status !== undefined && { status: data.status }),
        ...(data.dailyBudget !== undefined && { dailyBudget: data.dailyBudget }),
        ...(data.lifetimeBudget !== undefined && { lifetimeBudget: data.lifetimeBudget }),
        ...(data.daypartingEnabled !== undefined && { daypartingEnabled: data.daypartingEnabled }),
        ...(data.daypartingSchedule !== undefined && { daypartingSchedule: data.daypartingSchedule }),
        ...(data.startDate !== undefined && { startDate: data.startDate ? new Date(data.startDate) : null }),
        ...(data.endDate !== undefined && { endDate: data.endDate ? new Date(data.endDate) : null }),
      },
      include: { adSets: true },
    });

    await prisma.activityLog.create({
      data: {
        workspaceId: session.user.workspaceId,
        actor: session.user.id,
        action: 'campaign.updated',
        entityType: 'Campaign',
        entityId: campaign.id,
        details: { changes: Object.keys(data) },
      },
    });

    return apiSuccess(campaign);
  } catch (err) {
    if (err instanceof Response || (err && typeof err === 'object' && 'status' in err)) return err as Response;
    console.error('[PATCH /api/campaigns/[id]]', err);
    return apiError('Failed to update campaign', 500);
  }
}

// ── DELETE /api/campaigns/[id] ─────────────────────────────────
// Soft delete: archive the campaign
export async function DELETE(_req: NextRequest, { params }: RouteContext) {
  try {
    const session = await requireWorkspace();

    const existing = await prisma.campaign.findFirst({
      where: { id: params.id, workspaceId: session.user.workspaceId },
    });

    if (!existing) {
      return apiError('Campaign not found', 404);
    }

    const campaign = await prisma.campaign.update({
      where: { id: params.id },
      data: { status: 'ARCHIVED' },
    });

    await prisma.activityLog.create({
      data: {
        workspaceId: session.user.workspaceId,
        actor: session.user.id,
        action: 'campaign.archived',
        entityType: 'Campaign',
        entityId: campaign.id,
      },
    });

    return apiSuccess({ id: campaign.id, status: 'ARCHIVED' });
  } catch (err) {
    if (err instanceof Response || (err && typeof err === 'object' && 'status' in err)) return err as Response;
    console.error('[DELETE /api/campaigns/[id]]', err);
    return apiError('Failed to archive campaign', 500);
  }
}
