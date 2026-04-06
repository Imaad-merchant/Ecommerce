/**
 * Attribution Engine - Order matching, margin ROAS, LTV, dayparting
 * Tasks 72-78
 */

import { prisma } from '@/lib/db';
import { matchOrderToAd } from '@/services/meta/conversions';
import { Prisma } from '@prisma/client';

// ── Types ───────────────────────────────────────────────────

interface MarginROASResult {
  campaignId: string;
  revenue: number;
  cogs: number;
  margin: number;
  adSpend: number;
  marginROAS: number;
  grossROAS: number;
}

interface LTVResult {
  campaignId: string;
  customers: number;
  avgOrders: number;
  avg30dLTV: number;
  avg90dLTV: number;
  adSpend: number;
  ltv90ToCAC: number; // LTV:CAC ratio
}

interface NewVsReturningResult {
  campaignId: string;
  newCustomers: number;
  returningCustomers: number;
  newCustomerRevenue: number;
  returningCustomerRevenue: number;
  newCustomerPct: number;
  newCustomerCPA: number;
  returningCustomerCPA: number;
}

interface DaypartingResult {
  campaignId: string;
  hourlyROAS: Record<number, { roas: number; spend: number; conversions: number }>;
  dailyROAS: Record<number, { roas: number; spend: number; conversions: number }>;
  bestHours: number[];
  worstHours: number[];
  bestDays: number[];
  recommendedSchedule: Record<string, number[]>; // day -> active hours
}

// ── Attribution Engine ──────────────────────────────────────

export class AttributionEngine {
  /**
   * Match a Shopify order to a Meta ad using fbclid + UTM.
   * Tasks 72-73
   */
  async attributeOrder(orderId: string): Promise<{
    matched: boolean;
    confidence: string;
    attributionEventId?: string;
  }> {
    const result = await matchOrderToAd(orderId);
    return {
      matched: result.matched,
      confidence: result.confidence,
      attributionEventId: result.attributionEventId,
    };
  }

  /**
   * Attribute all unmatched orders within a time range.
   */
  async attributeAllOrders(
    workspaceId: string,
    since: Date
  ): Promise<{ matched: number; unmatched: number }> {
    const unattributed = await prisma.order.findMany({
      where: {
        workspaceId,
        orderDate: { gte: since },
        attributions: { none: {} },
      },
      select: { id: true },
    });

    let matched = 0;
    let unmatched = 0;

    for (const order of unattributed) {
      const result = await matchOrderToAd(order.id);
      if (result.matched) matched++;
      else unmatched++;
    }

    return { matched, unmatched };
  }

  /**
   * Task 74: Compute margin ROAS (revenue - COGS) / ad spend
   */
  async computeMarginROAS(campaignId: string): Promise<MarginROASResult> {
    const campaign = await prisma.campaign.findUniqueOrThrow({
      where: { id: campaignId },
      select: { metaId: true, workspaceId: true },
    });

    // Get all attributed orders for this campaign
    const attributions = await prisma.attributionEvent.findMany({
      where: {
        workspaceId: campaign.workspaceId,
        metaCampaignId: campaign.metaId,
      },
      select: {
        revenue: true,
        cost: true,
        margin: true,
      },
    });

    const revenue = attributions.reduce((s, a) => s + Number(a.revenue), 0);
    const cogs = attributions.reduce((s, a) => s + Number(a.cost ?? 0), 0);
    const margin = attributions.reduce(
      (s, a) => s + Number(a.margin ?? Number(a.revenue) - Number(a.cost ?? 0)),
      0
    );

    // Get total ad spend from MetricSnapshot
    const spendData = await prisma.metricSnapshot.aggregate({
      where: {
        metaCampaignId: campaign.metaId,
        workspaceId: campaign.workspaceId,
      },
      _sum: { spend: true },
    });

    const adSpend = Number(spendData._sum.spend ?? 0);
    const grossROAS = adSpend > 0 ? revenue / adSpend : 0;
    const marginROAS = adSpend > 0 ? margin / adSpend : 0;

    return {
      campaignId,
      revenue: Math.round(revenue * 100) / 100,
      cogs: Math.round(cogs * 100) / 100,
      margin: Math.round(margin * 100) / 100,
      adSpend: Math.round(adSpend * 100) / 100,
      marginROAS: Math.round(marginROAS * 100) / 100,
      grossROAS: Math.round(grossROAS * 100) / 100,
    };
  }

  /**
   * Task 75: Compute customer LTV for a campaign
   * Matches customers to their 90-day order history
   */
  async computeLTV(campaignId: string): Promise<LTVResult> {
    const campaign = await prisma.campaign.findUniqueOrThrow({
      where: { id: campaignId },
      select: { metaId: true, workspaceId: true },
    });

    // Get all attributed orders for this campaign with customer emails
    const attributedOrders = await prisma.attributionEvent.findMany({
      where: {
        workspaceId: campaign.workspaceId,
        metaCampaignId: campaign.metaId,
        orderId: { not: null },
      },
      select: {
        order: {
          select: {
            customerEmail: true,
            orderDate: true,
          },
        },
      },
    });

    // Get unique customer emails
    const customerEmails = new Set(
      attributedOrders
        .map((a) => a.order?.customerEmail)
        .filter((e): e is string => e !== null)
    );

    if (customerEmails.size === 0) {
      return {
        campaignId,
        customers: 0,
        avgOrders: 0,
        avg30dLTV: 0,
        avg90dLTV: 0,
        adSpend: 0,
        ltv90ToCAC: 0,
      };
    }

    // For each customer, get their total order history
    let total30dRevenue = 0;
    let total90dRevenue = 0;
    let totalOrders = 0;

    for (const email of customerEmails) {
      // Find the first attributed order date for this customer
      const firstAttribution = attributedOrders.find(
        (a) => a.order?.customerEmail === email
      );
      const firstDate = firstAttribution?.order?.orderDate ?? new Date();

      const date30d = new Date(firstDate);
      date30d.setDate(date30d.getDate() + 30);

      const date90d = new Date(firstDate);
      date90d.setDate(date90d.getDate() + 90);

      // Get all orders from this customer within windows
      const customerOrders = await prisma.order.findMany({
        where: {
          workspaceId: campaign.workspaceId,
          customerEmail: email,
          orderDate: { gte: firstDate },
        },
        select: {
          totalPrice: true,
          orderDate: true,
        },
        orderBy: { orderDate: 'asc' },
      });

      totalOrders += customerOrders.length;

      for (const order of customerOrders) {
        const revenue = Number(order.totalPrice);
        if (order.orderDate <= date30d) {
          total30dRevenue += revenue;
        }
        if (order.orderDate <= date90d) {
          total90dRevenue += revenue;
        }
      }
    }

    const customerCount = customerEmails.size;
    const avg30dLTV = customerCount > 0 ? total30dRevenue / customerCount : 0;
    const avg90dLTV = customerCount > 0 ? total90dRevenue / customerCount : 0;

    // Get total ad spend
    const spendData = await prisma.metricSnapshot.aggregate({
      where: {
        metaCampaignId: campaign.metaId,
        workspaceId: campaign.workspaceId,
      },
      _sum: { spend: true },
    });

    const adSpend = Number(spendData._sum.spend ?? 0);
    const cac = customerCount > 0 ? adSpend / customerCount : 0;
    const ltv90ToCAC = cac > 0 ? avg90dLTV / cac : 0;

    return {
      campaignId,
      customers: customerCount,
      avgOrders: customerCount > 0 ? totalOrders / customerCount : 0,
      avg30dLTV: Math.round(avg30dLTV * 100) / 100,
      avg90dLTV: Math.round(avg90dLTV * 100) / 100,
      adSpend: Math.round(adSpend * 100) / 100,
      ltv90ToCAC: Math.round(ltv90ToCAC * 100) / 100,
    };
  }

  /**
   * Task 76: New vs returning customer breakdown
   */
  async computeNewVsReturning(
    campaignId: string
  ): Promise<NewVsReturningResult> {
    const campaign = await prisma.campaign.findUniqueOrThrow({
      where: { id: campaignId },
      select: { metaId: true, workspaceId: true },
    });

    const attributedOrders = await prisma.attributionEvent.findMany({
      where: {
        workspaceId: campaign.workspaceId,
        metaCampaignId: campaign.metaId,
        orderId: { not: null },
      },
      select: {
        revenue: true,
        order: {
          select: {
            isNewCustomer: true,
            totalPrice: true,
          },
        },
      },
    });

    let newCustomers = 0;
    let returningCustomers = 0;
    let newRevenue = 0;
    let returningRevenue = 0;

    for (const attr of attributedOrders) {
      if (!attr.order) continue;

      const revenue = Number(attr.revenue);
      if (attr.order.isNewCustomer) {
        newCustomers++;
        newRevenue += revenue;
      } else {
        returningCustomers++;
        returningRevenue += revenue;
      }
    }

    const total = newCustomers + returningCustomers;

    // Get ad spend for CPA
    const spendData = await prisma.metricSnapshot.aggregate({
      where: {
        metaCampaignId: campaign.metaId,
        workspaceId: campaign.workspaceId,
      },
      _sum: { spend: true },
    });
    const adSpend = Number(spendData._sum.spend ?? 0);

    return {
      campaignId,
      newCustomers,
      returningCustomers,
      newCustomerRevenue: Math.round(newRevenue * 100) / 100,
      returningCustomerRevenue: Math.round(returningRevenue * 100) / 100,
      newCustomerPct: total > 0 ? Math.round((newCustomers / total) * 100) : 0,
      newCustomerCPA: newCustomers > 0 ? Math.round((adSpend * (newCustomers / total)) / newCustomers * 100) / 100 : 0,
      returningCustomerCPA: returningCustomers > 0 ? Math.round((adSpend * (returningCustomers / total)) / returningCustomers * 100) / 100 : 0,
    };
  }

  /**
   * Task 77: Dayparting analysis - ROAS by hour and day of week
   */
  async computeDayparting(campaignId: string): Promise<DaypartingResult> {
    const campaign = await prisma.campaign.findUniqueOrThrow({
      where: { id: campaignId },
      select: { metaId: true, workspaceId: true },
    });

    // Get hourly metric snapshots
    const snapshots = await prisma.metricSnapshot.findMany({
      where: {
        metaCampaignId: campaign.metaId,
        workspaceId: campaign.workspaceId,
        hour: { not: null },
      },
      select: {
        date: true,
        hour: true,
        spend: true,
        revenue: true,
        conversions: true,
      },
    });

    // Also get daily snapshots for day-of-week analysis
    const dailySnapshots = await prisma.metricSnapshot.findMany({
      where: {
        metaCampaignId: campaign.metaId,
        workspaceId: campaign.workspaceId,
      },
      select: {
        date: true,
        spend: true,
        revenue: true,
        conversions: true,
      },
    });

    // Aggregate by hour
    const hourlyData = new Map<number, { spend: number; revenue: number; conversions: number }>();
    for (let h = 0; h < 24; h++) {
      hourlyData.set(h, { spend: 0, revenue: 0, conversions: 0 });
    }

    for (const s of snapshots) {
      if (s.hour === null) continue;
      const existing = hourlyData.get(s.hour)!;
      existing.spend += Number(s.spend);
      existing.revenue += Number(s.revenue);
      existing.conversions += s.conversions;
    }

    // Aggregate by day of week (0 = Sunday, 6 = Saturday)
    const dailyData = new Map<number, { spend: number; revenue: number; conversions: number }>();
    for (let d = 0; d < 7; d++) {
      dailyData.set(d, { spend: 0, revenue: 0, conversions: 0 });
    }

    for (const s of dailySnapshots) {
      const dayOfWeek = new Date(s.date).getDay();
      const existing = dailyData.get(dayOfWeek)!;
      existing.spend += Number(s.spend);
      existing.revenue += Number(s.revenue);
      existing.conversions += s.conversions;
    }

    // Compute ROAS by hour
    const hourlyROAS: Record<number, { roas: number; spend: number; conversions: number }> = {};
    for (const [hour, data] of hourlyData) {
      hourlyROAS[hour] = {
        roas: data.spend > 0 ? Math.round((data.revenue / data.spend) * 100) / 100 : 0,
        spend: Math.round(data.spend * 100) / 100,
        conversions: data.conversions,
      };
    }

    // Compute ROAS by day
    const dailyROAS: Record<number, { roas: number; spend: number; conversions: number }> = {};
    for (const [day, data] of dailyData) {
      dailyROAS[day] = {
        roas: data.spend > 0 ? Math.round((data.revenue / data.spend) * 100) / 100 : 0,
        spend: Math.round(data.spend * 100) / 100,
        conversions: data.conversions,
      };
    }

    // Find best and worst hours
    const hourEntries = Object.entries(hourlyROAS)
      .map(([h, d]) => ({ hour: parseInt(h), ...d }))
      .filter((h) => h.spend > 0);

    hourEntries.sort((a, b) => b.roas - a.roas);
    const avgROAS = hourEntries.reduce((s, h) => s + h.roas, 0) / Math.max(hourEntries.length, 1);

    const bestHours = hourEntries.filter((h) => h.roas >= avgROAS * 1.2).map((h) => h.hour);
    const worstHours = hourEntries.filter((h) => h.roas < avgROAS * 0.5 && h.spend > 0).map((h) => h.hour);

    // Find best days
    const dayEntries = Object.entries(dailyROAS)
      .map(([d, data]) => ({ day: parseInt(d), ...data }))
      .filter((d) => d.spend > 0);
    dayEntries.sort((a, b) => b.roas - a.roas);
    const bestDays = dayEntries.filter((d) => d.roas >= avgROAS).map((d) => d.day);

    // Generate recommended schedule
    const recommendedSchedule: Record<string, number[]> = {};
    for (let d = 0; d < 7; d++) {
      // Include all hours except worst performing ones
      const activeHours = [];
      for (let h = 0; h < 24; h++) {
        if (!worstHours.includes(h)) {
          activeHours.push(h);
        }
      }
      recommendedSchedule[d.toString()] = activeHours;
    }

    return {
      campaignId,
      hourlyROAS,
      dailyROAS,
      bestHours,
      worstHours,
      bestDays,
      recommendedSchedule,
    };
  }

  /**
   * Task 78: Apply dayparting schedule to campaign
   */
  async applyDayparting(campaignId: string): Promise<{
    applied: boolean;
    schedule: Record<string, number[]>;
    reason: string;
  }> {
    const dayparting = await this.computeDayparting(campaignId);

    if (dayparting.worstHours.length === 0) {
      return {
        applied: false,
        schedule: {},
        reason: 'Not enough data to identify underperforming hours. Need more hourly metrics.',
      };
    }

    // Apply schedule to campaign
    await prisma.campaign.update({
      where: { id: campaignId },
      data: {
        daypartingEnabled: true,
        daypartingSchedule: dayparting.recommendedSchedule,
      },
    });

    const campaign = await prisma.campaign.findUniqueOrThrow({
      where: { id: campaignId },
      select: { workspaceId: true },
    });

    const reason = `Dayparting enabled — pausing ads during hours ${dayparting.worstHours.join(', ')} (below 50% of avg ROAS). Best hours: ${dayparting.bestHours.join(', ')}. Best days: ${dayparting.bestDays.map((d) => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d]).join(', ')}.`;

    await prisma.agentDecision.create({
      data: {
        workspaceId: campaign.workspaceId,
        decisionType: 'DAYPARTING_ENABLED',
        severity: 'INFO',
        entityType: 'Campaign',
        entityId: campaignId,
        reason,
        detailsJson: {
          hourlyROAS: dayparting.hourlyROAS,
          dailyROAS: dayparting.dailyROAS,
          bestHours: dayparting.bestHours,
          worstHours: dayparting.worstHours,
          schedule: dayparting.recommendedSchedule,
        },
      },
    });

    return {
      applied: true,
      schedule: dayparting.recommendedSchedule,
      reason,
    };
  }
}
