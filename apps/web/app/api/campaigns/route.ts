import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@adpilot/db';
import { requireAuth, apiError, apiSuccess } from '@/lib/api-client';
import { z } from 'zod';

export async function GET() {
  try {
    const user = await requireAuth();

    const campaigns = await prisma.campaign.findMany({
      where: { storeId: user.storeId },
      include: {
        adSets: {
          include: {
            _count: { select: { ads: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return apiSuccess(campaigns);
  } catch {
    return apiError('Unauthorized', 401);
  }
}

const createSchema = z.object({
  name: z.string().min(1).max(255),
  objective: z.enum(['CONVERSIONS', 'CATALOG_SALES', 'TRAFFIC', 'REACH', 'BRAND_AWARENESS']),
  dailyBudget: z.number().min(1),
  lifetimeBudget: z.number().optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth();
    const body = await req.json();
    const data = createSchema.parse(body);

    const campaign = await prisma.campaign.create({
      data: {
        storeId: user.storeId,
        name: data.name,
        objective: data.objective,
        dailyBudget: data.dailyBudget,
        lifetimeBudget: data.lifetimeBudget,
        startDate: data.startDate ? new Date(data.startDate) : null,
        endDate: data.endDate ? new Date(data.endDate) : null,
      },
    });

    await prisma.activityLog.create({
      data: {
        storeId: user.storeId,
        actor: `user:${user.id}`,
        action: 'CAMPAIGN_CREATED',
        severity: 'INFO',
        entityType: 'Campaign',
        entityId: campaign.id,
        details: { name: data.name, objective: data.objective, dailyBudget: data.dailyBudget },
      },
    });

    return apiSuccess(campaign, 201);
  } catch (err) {
    if (err instanceof z.ZodError) {
      return apiError(err.errors.map(e => e.message).join(', '));
    }
    return apiError('Failed to create campaign', 500);
  }
}
