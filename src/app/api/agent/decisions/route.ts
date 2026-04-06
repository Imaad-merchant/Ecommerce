import { NextRequest } from 'next/server';
import { prisma } from '@/lib/db';
import { requireWorkspace, apiSuccess, apiError } from '@/lib/api';

// ── GET /api/agent/decisions ───────────────────────────────────
// Paginated agent decision log with filters
export async function GET(req: NextRequest) {
  try {
    const session = await requireWorkspace();
    const { searchParams } = req.nextUrl;
    const workspaceId = session.user.workspaceId;

    const page = Math.max(1, parseInt(searchParams.get('page') ?? '1', 10));
    const limit = Math.min(100, Math.max(1, parseInt(searchParams.get('limit') ?? '25', 10)));
    const skip = (page - 1) * limit;

    // Filters
    const type = searchParams.get('type'); // DecisionType enum value
    const severity = searchParams.get('severity'); // Severity enum value
    const startDate = searchParams.get('startDate');
    const endDate = searchParams.get('endDate');
    const approvalStatus = searchParams.get('approvalStatus');
    const entityType = searchParams.get('entityType');
    const entityId = searchParams.get('entityId');

    const where: Record<string, unknown> = { workspaceId };

    if (type) where.decisionType = type;
    if (severity) where.severity = severity;
    if (approvalStatus) where.approvalStatus = approvalStatus;
    if (entityType) where.entityType = entityType;
    if (entityId) where.entityId = entityId;

    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) (where.createdAt as Record<string, unknown>).gte = new Date(startDate);
      if (endDate) (where.createdAt as Record<string, unknown>).lte = new Date(endDate);
    }

    const [decisions, total] = await Promise.all([
      prisma.agentDecision.findMany({
        where,
        include: {
          approvalRequests: {
            include: {
              approver: {
                select: { id: true, name: true, email: true },
              },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.agentDecision.count({ where }),
    ]);

    return apiSuccess({
      decisions,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  } catch (err) {
    if (err instanceof Response || (err && typeof err === 'object' && 'status' in err)) return err as Response;
    console.error('[GET /api/agent/decisions]', err);
    return apiError('Failed to fetch decisions', 500);
  }
}
