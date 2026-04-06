import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireWorkspace, apiError } from '@/lib/api';
import { startOfDay, endOfDay, subDays, format } from 'date-fns';

// ── GET /api/export ────────────────────────────────────────────
// Task 90: Export performance report as CSV
export async function GET(req: NextRequest) {
  try {
    const session = await requireWorkspace();
    const { searchParams } = req.nextUrl;
    const workspaceId = session.user.workspaceId;

    const exportFormat = searchParams.get('format') || 'csv';
    const days = Math.min(90, Math.max(1, parseInt(searchParams.get('days') ?? '30', 10)));
    const startDate = searchParams.get('startDate')
      ? startOfDay(new Date(searchParams.get('startDate')!))
      : startOfDay(subDays(new Date(), days));
    const endDateParam = searchParams.get('endDate')
      ? endOfDay(new Date(searchParams.get('endDate')!))
      : endOfDay(new Date());

    const reportType = searchParams.get('report') || 'daily'; // daily, variants, campaigns

    if (exportFormat !== 'csv') {
      return apiError('Only CSV format is currently supported', 400);
    }

    let csvContent: string;
    let filename: string;

    switch (reportType) {
      case 'variants':
        ({ csv: csvContent, filename } = await exportVariantsReport(workspaceId, startDate, endDateParam));
        break;
      case 'campaigns':
        ({ csv: csvContent, filename } = await exportCampaignsReport(workspaceId, startDate, endDateParam));
        break;
      case 'daily':
      default:
        ({ csv: csvContent, filename } = await exportDailyReport(workspaceId, startDate, endDateParam));
    }

    return new NextResponse(csvContent, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${filename}"`,
      },
    });
  } catch (err) {
    if (err instanceof Response || (err && typeof err === 'object' && 'status' in err)) return err as Response;
    console.error('[GET /api/export]', err);
    return apiError('Failed to export data', 500);
  }
}

async function exportDailyReport(workspaceId: string, startDate: Date, endDate: Date) {
  const dailyMetrics = await prisma.metricSnapshot.groupBy({
    by: ['date'],
    where: { workspaceId, date: { gte: startDate, lte: endDate } },
    _sum: {
      spend: true,
      revenue: true,
      impressions: true,
      clicks: true,
      conversions: true,
      purchases: true,
    },
    orderBy: { date: 'asc' },
  });

  const headers = ['Date', 'Spend', 'Revenue', 'ROAS', 'Impressions', 'Clicks', 'CTR', 'Conversions', 'CPA', 'Purchases'];
  const rows = dailyMetrics.map((d) => {
    const spend = Number(d._sum.spend ?? 0);
    const revenue = Number(d._sum.revenue ?? 0);
    const impressions = d._sum.impressions ?? 0;
    const clicks = d._sum.clicks ?? 0;
    const conversions = d._sum.conversions ?? 0;
    return [
      format(d.date, 'yyyy-MM-dd'),
      spend.toFixed(2),
      revenue.toFixed(2),
      spend > 0 ? (revenue / spend).toFixed(2) : '0',
      impressions.toString(),
      clicks.toString(),
      impressions > 0 ? ((clicks / impressions) * 100).toFixed(2) + '%' : '0%',
      conversions.toString(),
      conversions > 0 ? (spend / conversions).toFixed(2) : '0',
      (d._sum.purchases ?? 0).toString(),
    ];
  });

  const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  const filename = `adloop-daily-report-${format(startDate, 'yyyy-MM-dd')}-to-${format(endDate, 'yyyy-MM-dd')}.csv`;

  return { csv, filename };
}

async function exportVariantsReport(workspaceId: string, _startDate: Date, _endDate: Date) {
  const variants = await prisma.adVariant.findMany({
    where: { workspaceId, status: { not: 'ARCHIVED' } },
    include: { product: { select: { title: true } } },
    orderBy: { revenue: 'desc' },
  });

  const headers = [
    'Variant ID', 'Product', 'Headline', 'Angle', 'Status',
    'Impressions', 'Clicks', 'CTR', 'Conversions', 'Spend', 'Revenue',
    'ROAS', 'Budget Share', 'Is Winner', 'Created',
  ];

  const rows = variants.map((v) => {
    const spend = Number(v.spend);
    const revenue = Number(v.revenue);
    return [
      v.id,
      `"${(v.product?.title ?? '').replace(/"/g, '""')}"`,
      `"${v.headline.replace(/"/g, '""')}"`,
      v.angle,
      v.status,
      v.impressions.toString(),
      v.clicks.toString(),
      v.impressions > 0 ? ((v.clicks / v.impressions) * 100).toFixed(2) + '%' : '0%',
      v.conversions.toString(),
      spend.toFixed(2),
      revenue.toFixed(2),
      spend > 0 ? (revenue / spend).toFixed(2) : '0',
      v.budgetShare !== null ? (v.budgetShare * 100).toFixed(1) + '%' : 'N/A',
      v.isWinner ? 'Yes' : 'No',
      format(v.createdAt, 'yyyy-MM-dd'),
    ];
  });

  const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  const filename = `adloop-variants-report-${format(new Date(), 'yyyy-MM-dd')}.csv`;

  return { csv, filename };
}

async function exportCampaignsReport(workspaceId: string, startDate: Date, endDate: Date) {
  const campaigns = await prisma.campaign.findMany({
    where: { workspaceId, status: { not: 'ARCHIVED' } },
    include: {
      adSets: {
        include: { _count: { select: { ads: true } } },
      },
    },
  });

  const headers = [
    'Campaign', 'Status', 'Daily Budget', 'Ad Sets', 'Total Ads',
    'Spend', 'Revenue', 'ROAS', 'Is DCO', 'Created',
  ];

  const rows = await Promise.all(
    campaigns.map(async (c) => {
      const metrics = await prisma.metricSnapshot.aggregate({
        where: {
          workspaceId,
          metaCampaignId: c.metaId || c.id,
          date: { gte: startDate, lte: endDate },
        },
        _sum: { spend: true, revenue: true },
      });
      const spend = Number(metrics._sum.spend ?? 0);
      const revenue = Number(metrics._sum.revenue ?? 0);
      const totalAds = c.adSets.reduce((acc, s) => acc + s._count.ads, 0);

      return [
        `"${c.name.replace(/"/g, '""')}"`,
        c.status,
        Number(c.dailyBudget).toFixed(2),
        c.adSets.length.toString(),
        totalAds.toString(),
        spend.toFixed(2),
        revenue.toFixed(2),
        spend > 0 ? (revenue / spend).toFixed(2) : '0',
        c.isDCO ? 'Yes' : 'No',
        format(c.createdAt, 'yyyy-MM-dd'),
      ];
    })
  );

  const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  const filename = `adloop-campaigns-report-${format(startDate, 'yyyy-MM-dd')}-to-${format(endDate, 'yyyy-MM-dd')}.csv`;

  return { csv, filename };
}
