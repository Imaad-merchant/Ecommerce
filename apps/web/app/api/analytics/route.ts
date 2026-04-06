import { NextRequest } from 'next/server';
import { prisma } from '@adpilot/db';
import { requireAuth, apiError, apiSuccess } from '@/lib/api-client';

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth();
    const searchParams = req.nextUrl.searchParams;
    const days = parseInt(searchParams.get('days') || '30');

    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    // Aggregate metrics
    const metrics = await prisma.adMetricSnapshot.aggregate({
      where: {
        ad: { adSet: { campaign: { storeId: user.storeId } } },
        date: { gte: since },
      },
      _sum: {
        impressions: true,
        clicks: true,
        conversions: true,
        spend: true,
        revenue: true,
        purchases: true,
      },
    });

    const totalSpend = Number(metrics._sum.spend || 0);
    const totalRevenue = Number(metrics._sum.revenue || 0);
    const totalImpressions = metrics._sum.impressions || 0;
    const totalClicks = metrics._sum.clicks || 0;
    const totalConversions = metrics._sum.conversions || 0;

    // Daily time series
    const dailyMetrics = await prisma.adMetricSnapshot.groupBy({
      by: ['date'],
      where: {
        ad: { adSet: { campaign: { storeId: user.storeId } } },
        date: { gte: since },
      },
      _sum: {
        impressions: true,
        clicks: true,
        conversions: true,
        spend: true,
        revenue: true,
      },
      orderBy: { date: 'asc' },
    });

    // Top performing ad variations
    const topVariations = await prisma.adVariation.findMany({
      where: {
        product: { storeId: user.storeId },
        status: 'ACTIVE',
        impressions: { gt: 0 },
      },
      orderBy: { score: 'desc' },
      take: 10,
      include: {
        product: { select: { title: true } },
      },
    });

    return apiSuccess({
      overview: {
        totalSpend,
        totalRevenue,
        roas: totalSpend > 0 ? totalRevenue / totalSpend : 0,
        impressions: totalImpressions,
        clicks: totalClicks,
        conversions: totalConversions,
        ctr: totalImpressions > 0 ? totalClicks / totalImpressions : 0,
        cpa: totalConversions > 0 ? totalSpend / totalConversions : 0,
        cpc: totalClicks > 0 ? totalSpend / totalClicks : 0,
      },
      timeSeries: dailyMetrics.map(d => ({
        date: d.date.toISOString().slice(0, 10),
        spend: Number(d._sum.spend || 0),
        revenue: Number(d._sum.revenue || 0),
        impressions: d._sum.impressions || 0,
        clicks: d._sum.clicks || 0,
        conversions: d._sum.conversions || 0,
      })),
      topVariations,
    });
  } catch {
    return apiError('Unauthorized', 401);
  }
}
