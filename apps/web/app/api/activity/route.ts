import { NextRequest } from 'next/server';
import { prisma } from '@adpilot/db';
import { requireAuth, apiError, apiSuccess } from '@/lib/api-client';

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth();
    const searchParams = req.nextUrl.searchParams;
    const page = parseInt(searchParams.get('page') || '1');
    const limit = parseInt(searchParams.get('limit') || '50');
    const severity = searchParams.get('severity');
    const action = searchParams.get('action');

    const where: any = { storeId: user.storeId };
    if (severity) where.severity = severity;
    if (action) where.action = { contains: action };

    const [logs, total] = await Promise.all([
      prisma.activityLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.activityLog.count({ where }),
    ]);

    return apiSuccess({
      logs,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch {
    return apiError('Unauthorized', 401);
  }
}
