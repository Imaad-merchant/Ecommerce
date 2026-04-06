import { prisma } from '@adpilot/db';
import { requireAuth, apiError, apiSuccess } from '@/lib/api-client';

export async function GET() {
  try {
    const user = await requireAuth();

    const products = await prisma.product.findMany({
      where: { storeId: user.storeId },
      include: {
        _count: {
          select: { adVariations: true },
        },
        adVariations: {
          where: { status: 'ACTIVE' },
          select: { id: true },
        },
      },
      orderBy: { updatedAt: 'desc' },
    });

    return apiSuccess(products);
  } catch {
    return apiError('Unauthorized', 401);
  }
}
