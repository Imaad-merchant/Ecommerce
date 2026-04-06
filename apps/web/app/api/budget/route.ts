import { NextRequest } from 'next/server';
import { prisma } from '@adpilot/db';
import { requireAuth, apiError, apiSuccess } from '@/lib/api-client';
import { z } from 'zod';

export async function GET() {
  try {
    const user = await requireAuth();

    const [guardrail, rules, adSets] = await Promise.all([
      prisma.guardrail.findUnique({ where: { storeId: user.storeId } }),
      prisma.budgetRule.findMany({ where: { storeId: user.storeId }, orderBy: { createdAt: 'desc' } }),
      prisma.adSet.findMany({
        where: { campaign: { storeId: user.storeId, status: 'ACTIVE' }, status: 'ACTIVE' },
        include: {
          campaign: { select: { name: true } },
          _count: { select: { ads: true } },
        },
      }),
    ]);

    return apiSuccess({ guardrail, rules, allocations: adSets });
  } catch {
    return apiError('Unauthorized', 401);
  }
}

const guardrailSchema = z.object({
  maxDailySpend: z.number().min(1),
  maxBudgetShiftPct: z.number().min(1).max(100),
  minBudgetPerAdSet: z.number().min(1),
  maxBudgetPerAdSet: z.number().min(1),
  minActiveAds: z.number().min(1),
  maxActiveAds: z.number().min(1),
  pauseOnAnomalySpike: z.boolean(),
  anomalySpendThreshold: z.number().min(1),
  minDataPointsForOptim: z.number().min(1),
  requireApprovalAbove: z.number().nullable(),
});

export async function PUT(req: NextRequest) {
  try {
    const user = await requireAuth();
    const body = await req.json();
    const data = guardrailSchema.parse(body);

    const guardrail = await prisma.guardrail.upsert({
      where: { storeId: user.storeId },
      create: { storeId: user.storeId, ...data },
      update: data,
    });

    await prisma.activityLog.create({
      data: {
        storeId: user.storeId,
        actor: `user:${user.id}`,
        action: 'GUARDRAILS_UPDATED',
        severity: 'INFO',
        details: data,
      },
    });

    return apiSuccess(guardrail);
  } catch (err) {
    if (err instanceof z.ZodError) return apiError(err.errors.map(e => e.message).join(', '));
    return apiError('Failed to update guardrails', 500);
  }
}
