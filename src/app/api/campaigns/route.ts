import { NextRequest } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/db';
import { requireWorkspace, apiSuccess, apiError } from '@/lib/api';

// ── GET /api/campaigns ─────────────────────────────────────────
// List campaigns for the authenticated workspace
export async function GET(req: NextRequest) {
  try {
    const session = await requireWorkspace();
    const { searchParams } = req.nextUrl;

    const status = searchParams.get('status') ?? undefined;
    const page = Math.max(1, parseInt(searchParams.get('page') ?? '1', 10));
    const limit = Math.min(100, Math.max(1, parseInt(searchParams.get('limit') ?? '25', 10)));
    const skip = (page - 1) * limit;

    const where: Record<string, unknown> = {
      workspaceId: session.user.workspaceId,
      status: status ? { not: 'ARCHIVED' } : { not: 'ARCHIVED' },
    };

    if (status) {
      where.status = status;
    }

    const [campaigns, total] = await Promise.all([
      prisma.campaign.findMany({
        where,
        include: {
          adSets: {
            include: {
              _count: { select: { ads: true } },
            },
          },
        },
        orderBy: { updatedAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.campaign.count({ where }),
    ]);

    return apiSuccess({
      campaigns,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  } catch (err) {
    if (err instanceof Response || (err && typeof err === 'object' && 'status' in err)) return err as Response;
    console.error('[GET /api/campaigns]', err);
    return apiError('Failed to fetch campaigns', 500);
  }
}

// ── POST /api/campaigns ────────────────────────────────────────
// Create a new campaign (supports DCO - Task 28)

const DaypartingScheduleSchema = z.record(
  z.string().regex(/^[0-6]$/),
  z.array(z.number().min(0).max(23))
);

const CreateCampaignSchema = z.object({
  name: z.string().min(1).max(255),
  objective: z.string().default('OUTCOME_SALES'),
  dailyBudget: z.number().positive(),
  lifetimeBudget: z.number().positive().optional(),
  isDCO: z.boolean().default(false),
  daypartingEnabled: z.boolean().default(false),
  daypartingSchedule: DaypartingScheduleSchema.optional(),
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
  // DCO fields (Task 28)
  adSets: z.array(z.object({
    name: z.string().min(1),
    dailyBudget: z.number().positive(),
    targetingJson: z.record(z.unknown()).default({}),
    placementJson: z.record(z.unknown()).default({}),
    bidStrategy: z.string().default('LOWEST_COST'),
    optimizationGoal: z.string().default('OFFSITE_CONVERSIONS'),
    audienceId: z.string().optional(),
  })).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const session = await requireWorkspace();
    const body = await req.json();
    const parsed = CreateCampaignSchema.safeParse(body);

    if (!parsed.success) {
      return apiError('Validation failed', 400, { issues: parsed.error.issues });
    }

    const data = parsed.data;

    const campaign = await prisma.campaign.create({
      data: {
        workspaceId: session.user.workspaceId,
        name: data.name,
        objective: data.objective,
        dailyBudget: data.dailyBudget,
        lifetimeBudget: data.lifetimeBudget,
        isDCO: data.isDCO,
        daypartingEnabled: data.daypartingEnabled,
        daypartingSchedule: data.daypartingSchedule ?? undefined,
        startDate: data.startDate ? new Date(data.startDate) : undefined,
        endDate: data.endDate ? new Date(data.endDate) : undefined,
        adSets: data.adSets
          ? {
              create: data.adSets.map((adSet) => ({
                workspaceId: session.user.workspaceId,
                name: adSet.name,
                dailyBudget: adSet.dailyBudget,
                targetingJson: adSet.targetingJson,
                placementJson: adSet.placementJson,
                bidStrategy: adSet.bidStrategy,
                optimizationGoal: adSet.optimizationGoal,
                audienceId: adSet.audienceId,
              })),
            }
          : undefined,
      },
      include: {
        adSets: true,
      },
    });

    // Log activity
    await prisma.activityLog.create({
      data: {
        workspaceId: session.user.workspaceId,
        actor: session.user.id,
        action: 'campaign.created',
        entityType: 'Campaign',
        entityId: campaign.id,
        details: { name: campaign.name, isDCO: campaign.isDCO },
      },
    });

    return apiSuccess(campaign, 201);
  } catch (err) {
    if (err instanceof Response || (err && typeof err === 'object' && 'status' in err)) return err as Response;
    console.error('[POST /api/campaigns]', err);
    return apiError('Failed to create campaign', 500);
  }
}
