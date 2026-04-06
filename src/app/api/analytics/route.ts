import { NextRequest } from 'next/server';
import { prisma } from '@/lib/db';
import { requireWorkspace, apiSuccess, apiError } from '@/lib/api';
import { startOfDay, endOfDay, subDays, format } from 'date-fns';

// ── GET /api/analytics ─────────────────────────────────────────
// Analytics data with date range. Returns overview, time series, top variants,
// margin-adjusted ROAS (Task 74), LTV per campaign (Task 75),
// new vs returning (Task 76), dayparting data (Task 77)
export async function GET(req: NextRequest) {
  try {
    const session = await requireWorkspace();
    const { searchParams } = req.nextUrl;
    const workspaceId = session.user.workspaceId;

    const days = Math.min(90, Math.max(1, parseInt(searchParams.get('days') ?? '30', 10)));
    const startDate = searchParams.get('startDate')
      ? startOfDay(new Date(searchParams.get('startDate')!))
      : startOfDay(subDays(new Date(), days));
    const endDateParam = searchParams.get('endDate')
      ? endOfDay(new Date(searchParams.get('endDate')!))
      : endOfDay(new Date());

    // ── Overview Metrics ──────────────────────────────────────
    const metrics = await prisma.metricSnapshot.aggregate({
      where: {
        workspaceId,
        date: { gte: startDate, lte: endDateParam },
      },
      _sum: {
        spend: true,
        revenue: true,
        impressions: true,
        clicks: true,
        conversions: true,
        purchases: true,
        addToCarts: true,
      },
    });

    const totalSpend = Number(metrics._sum.spend ?? 0);
    const totalRevenue = Number(metrics._sum.revenue ?? 0);
    const totalClicks = metrics._sum.clicks ?? 0;
    const totalImpressions = metrics._sum.impressions ?? 0;
    const totalConversions = metrics._sum.conversions ?? 0;

    const roas = totalSpend > 0 ? totalRevenue / totalSpend : 0;
    const cpa = totalConversions > 0 ? totalSpend / totalConversions : 0;
    const ctr = totalImpressions > 0 ? (totalClicks / totalImpressions) * 100 : 0;

    // ── Margin-Adjusted ROAS (Task 74) ────────────────────────
    const attributionAgg = await prisma.attributionEvent.aggregate({
      where: {
        workspaceId,
        conversionTime: { gte: startDate, lte: endDateParam },
      },
      _sum: {
        revenue: true,
        cost: true,
        margin: true,
      },
    });

    const totalMargin = Number(attributionAgg._sum.margin ?? 0);
    const marginAdjustedROAS = totalSpend > 0 ? totalMargin / totalSpend : 0;

    // ── Time Series ───────────────────────────────────────────
    const dailyMetrics = await prisma.metricSnapshot.groupBy({
      by: ['date'],
      where: {
        workspaceId,
        date: { gte: startDate, lte: endDateParam },
      },
      _sum: {
        spend: true,
        revenue: true,
        impressions: true,
        clicks: true,
        conversions: true,
      },
      orderBy: { date: 'asc' },
    });

    const timeSeries = dailyMetrics.map((d) => {
      const daySpend = Number(d._sum.spend ?? 0);
      const dayRevenue = Number(d._sum.revenue ?? 0);
      const dayClicks = d._sum.clicks ?? 0;
      const dayImpressions = d._sum.impressions ?? 0;
      const dayConversions = d._sum.conversions ?? 0;

      return {
        date: format(d.date, 'yyyy-MM-dd'),
        spend: daySpend,
        revenue: dayRevenue,
        impressions: dayImpressions,
        clicks: dayClicks,
        conversions: dayConversions,
        roas: daySpend > 0 ? dayRevenue / daySpend : 0,
        ctr: dayImpressions > 0 ? (dayClicks / dayImpressions) * 100 : 0,
        cpa: dayConversions > 0 ? daySpend / dayConversions : 0,
      };
    });

    // ── Top Variants ──────────────────────────────────────────
    const topVariants = await prisma.adVariant.findMany({
      where: {
        workspaceId,
        status: { in: ['ACTIVE', 'WINNER'] },
        impressions: { gt: 0 },
      },
      orderBy: { revenue: 'desc' },
      take: 10,
      select: {
        id: true,
        headline: true,
        primaryText: true,
        angle: true,
        status: true,
        impressions: true,
        clicks: true,
        conversions: true,
        spend: true,
        revenue: true,
        budgetShare: true,
        isWinner: true,
        product: { select: { id: true, title: true, imageUrls: true } },
      },
    });

    const topVariantsWithROAS = topVariants.map((v) => ({
      ...v,
      spend: Number(v.spend),
      revenue: Number(v.revenue),
      roas: Number(v.spend) > 0 ? Number(v.revenue) / Number(v.spend) : 0,
      ctr: v.impressions > 0 ? (v.clicks / v.impressions) * 100 : 0,
    }));

    // ── LTV per Campaign (Task 75) ────────────────────────────
    const campaigns = await prisma.campaign.findMany({
      where: { workspaceId, status: { not: 'ARCHIVED' } },
      select: { id: true, name: true, status: true },
    });

    const ltvPerCampaign = await Promise.all(
      campaigns.map(async (campaign) => {
        const campaignMetrics = await prisma.metricSnapshot.aggregate({
          where: {
            workspaceId,
            metaCampaignId: campaign.id,
            date: { gte: startDate, lte: endDateParam },
          },
          _sum: { spend: true, revenue: true, conversions: true },
        });

        // Get unique customers from this campaign's attributed orders
        const attributions = await prisma.attributionEvent.findMany({
          where: { workspaceId, metaCampaignId: campaign.id },
          select: { orderId: true },
        });

        const orderIds = attributions.map((a) => a.orderId).filter(Boolean) as string[];
        let avgLTV = 0;

        if (orderIds.length > 0) {
          const customers = await prisma.order.findMany({
            where: { id: { in: orderIds } },
            select: { customerEmail: true },
            distinct: ['customerEmail'],
          });

          const customerEmails = customers
            .map((c) => c.customerEmail)
            .filter(Boolean) as string[];

          if (customerEmails.length > 0) {
            const totalCustomerRevenue = await prisma.order.aggregate({
              where: { workspaceId, customerEmail: { in: customerEmails } },
              _sum: { totalPrice: true },
            });
            avgLTV = Number(totalCustomerRevenue._sum.totalPrice ?? 0) / customerEmails.length;
          }
        }

        return {
          campaignId: campaign.id,
          name: campaign.name,
          status: campaign.status,
          spend: Number(campaignMetrics._sum.spend ?? 0),
          revenue: Number(campaignMetrics._sum.revenue ?? 0),
          conversions: campaignMetrics._sum.conversions ?? 0,
          avgLTV,
        };
      })
    );

    // ── New vs Returning (Task 76) ────────────────────────────
    const orderStats = await prisma.order.groupBy({
      by: ['isNewCustomer'],
      where: {
        workspaceId,
        orderDate: { gte: startDate, lte: endDateParam },
      },
      _count: true,
      _sum: { totalPrice: true },
    });

    const newVsReturning = {
      new: {
        orders: orderStats.find((s) => s.isNewCustomer)?._count ?? 0,
        revenue: Number(orderStats.find((s) => s.isNewCustomer)?._sum.totalPrice ?? 0),
      },
      returning: {
        orders: orderStats.find((s) => !s.isNewCustomer)?._count ?? 0,
        revenue: Number(orderStats.find((s) => !s.isNewCustomer)?._sum.totalPrice ?? 0),
      },
    };

    // ── Dayparting Data (Task 77) ─────────────────────────────
    const hourlyMetrics = await prisma.metricSnapshot.groupBy({
      by: ['hour'],
      where: {
        workspaceId,
        date: { gte: startDate, lte: endDateParam },
        hour: { not: null },
      },
      _sum: {
        spend: true,
        revenue: true,
        clicks: true,
        impressions: true,
        conversions: true,
      },
      orderBy: { hour: 'asc' },
    });

    const dayparting = hourlyMetrics.map((h) => {
      const hSpend = Number(h._sum.spend ?? 0);
      const hRevenue = Number(h._sum.revenue ?? 0);
      return {
        hour: h.hour,
        spend: hSpend,
        revenue: hRevenue,
        roas: hSpend > 0 ? hRevenue / hSpend : 0,
        clicks: h._sum.clicks ?? 0,
        impressions: h._sum.impressions ?? 0,
        conversions: h._sum.conversions ?? 0,
      };
    });

    return apiSuccess({
      overview: {
        totalSpend,
        totalRevenue,
        roas,
        marginAdjustedROAS,
        conversions: totalConversions,
        cpa,
        ctr,
        impressions: totalImpressions,
        clicks: totalClicks,
        purchases: metrics._sum.purchases ?? 0,
        addToCarts: metrics._sum.addToCarts ?? 0,
      },
      timeSeries,
      topVariants: topVariantsWithROAS,
      ltvPerCampaign,
      newVsReturning,
      dayparting,
      dateRange: {
        start: startDate.toISOString(),
        end: endDateParam.toISOString(),
      },
    });
  } catch (err) {
    if (err instanceof Response || (err && typeof err === 'object' && 'status' in err)) return err as Response;
    console.error('[GET /api/analytics]', err);
    return apiError('Failed to fetch analytics', 500);
  }
}
