import { NextRequest } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/db';
import { requireWorkspace, apiSuccess, apiError } from '@/lib/api';

// ── GET /api/audiences ─────────────────────────────────────────
// List audiences with overlap warnings
export async function GET(req: NextRequest) {
  try {
    const session = await requireWorkspace();
    const { searchParams } = req.nextUrl;
    const workspaceId = session.user.workspaceId;

    const type = searchParams.get('type') ?? undefined;
    const page = Math.max(1, parseInt(searchParams.get('page') ?? '1', 10));
    const limit = Math.min(100, Math.max(1, parseInt(searchParams.get('limit') ?? '25', 10)));
    const skip = (page - 1) * limit;

    const where: Record<string, unknown> = { workspaceId };
    if (type) where.type = type;

    const [audiences, total] = await Promise.all([
      prisma.audience.findMany({
        where,
        include: {
          adSets: {
            select: { id: true, name: true, dailyBudget: true },
          },
        },
        orderBy: { updatedAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.audience.count({ where }),
    ]);

    // Add overlap warnings
    const audiencesWithWarnings = audiences.map((audience) => ({
      ...audience,
      hasOverlapWarning: (audience.overlapPct ?? 0) > 0.3,
      overlappingAudiences: audience.overlapsWith.length,
    }));

    return apiSuccess({
      audiences: audiencesWithWarnings,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  } catch (err) {
    if (err instanceof Response || (err && typeof err === 'object' && 'status' in err)) return err as Response;
    console.error('[GET /api/audiences]', err);
    return apiError('Failed to fetch audiences', 500);
  }
}

// ── POST /api/audiences ────────────────────────────────────────
// Create a new audience (lookalike or retargeting)

const CreateAudienceSchema = z.object({
  name: z.string().min(1).max(255),
  type: z.enum([
    'LOOKALIKE',
    'RETARGETING_VISITORS',
    'RETARGETING_ATC',
    'RETARGETING_CHECKOUT',
    'CUSTOM',
    'INTEREST',
    'BROAD',
  ]),
  description: z.string().optional(),
  // Lookalike-specific
  sourceAudienceId: z.string().optional(),
  lookalikePercent: z.number().min(1).max(10).optional(),
  country: z.string().optional(),
  // Retargeting-specific
  retargetingDays: z.number().int().min(1).max(180).optional(),
  includeEvents: z.array(z.string()).optional(),
  excludeEvents: z.array(z.string()).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const session = await requireWorkspace();
    const body = await req.json();
    const parsed = CreateAudienceSchema.safeParse(body);

    if (!parsed.success) {
      return apiError('Validation failed', 400, { issues: parsed.error.issues });
    }

    const data = parsed.data;
    const workspaceId = session.user.workspaceId;

    // Check for overlap with existing audiences of the same type
    const existingAudiences = await prisma.audience.findMany({
      where: { workspaceId, type: data.type },
      select: { id: true, name: true, size: true },
    });

    const audience = await prisma.audience.create({
      data: {
        workspaceId,
        name: data.name,
        type: data.type,
        description: data.description,
      },
    });

    // If there are existing audiences of the same type, flag potential overlap
    if (existingAudiences.length > 0) {
      const overlapIds = existingAudiences.map((a) => a.id);
      await prisma.audience.update({
        where: { id: audience.id },
        data: {
          overlapsWith: overlapIds,
          overlapPct: 0, // Will be calculated by the worker after Meta sync
        },
      });

      // Also update existing audiences to know about this new one
      for (const existing of existingAudiences) {
        await prisma.audience.update({
          where: { id: existing.id },
          data: {
            overlapsWith: { push: audience.id },
          },
        });
      }
    }

    // Log a decision if this creates a potential overlap issue
    if (existingAudiences.length > 0) {
      await prisma.agentDecision.create({
        data: {
          workspaceId,
          decisionType: 'AUDIENCE_CREATED',
          severity: 'INFO',
          entityType: 'Audience',
          entityId: audience.id,
          reason: `New ${data.type} audience "${data.name}" created. Potential overlap with ${existingAudiences.length} existing audiences of the same type.`,
          detailsJson: {
            existingAudiences: existingAudiences.map((a) => ({ id: a.id, name: a.name })),
          },
        },
      });
    }

    await prisma.activityLog.create({
      data: {
        workspaceId,
        actor: session.user.id,
        action: 'audience.created',
        entityType: 'Audience',
        entityId: audience.id,
        details: { name: data.name, type: data.type },
      },
    });

    return apiSuccess(audience, 201);
  } catch (err) {
    if (err instanceof Response || (err && typeof err === 'object' && 'status' in err)) return err as Response;
    console.error('[POST /api/audiences]', err);
    return apiError('Failed to create audience', 500);
  }
}
