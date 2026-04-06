/**
 * Notification & Alert Service - Slack, email, event-driven alerts
 * Tasks 56, 100
 */

import { prisma } from '@/lib/db';
import type { AdVariant } from '@prisma/client';

// ── Types ───────────────────────────────────────────────────

interface SlackBlock {
  type: string;
  text?: { type: string; text: string; emoji?: boolean };
  fields?: Array<{ type: string; text: string }>;
  elements?: Array<{ type: string; text: string }>;
  accessory?: unknown;
}

interface DigestData {
  totalSpend: number;
  totalRevenue: number;
  overallROAS: number;
  topWinner: { headline: string; roas: number; spend: number } | null;
  killCount: number;
  fatigueCount: number;
  newVariantsGenerated: number;
  activeCampaigns: number;
  decisionsToday: Array<{ type: string; reason: string }>;
}

interface AnomalyDetails {
  type: 'spend_spike' | 'roas_crash' | 'ctr_drop' | 'zero_conversions';
  metric: string;
  expected: number;
  actual: number;
  entityType: string;
  entityId: string;
  entityName: string;
}

// ── Slack Alert ─────────────────────────────────────────────

export async function sendSlackAlert(
  workspaceIdOrMessage: string,
  messageOrOptions?: string | {
    blocks?: SlackBlock[];
    channel?: string;
    severity?: 'info' | 'warning' | 'error' | 'critical';
  },
  options?: {
    blocks?: SlackBlock[];
    channel?: string;
    severity?: 'info' | 'warning' | 'error' | 'critical';
  }
): Promise<{ sent: boolean }> {
  // Support both (message) and (workspaceId, message, options) signatures
  let message: string;
  let opts: {
    blocks?: SlackBlock[];
    channel?: string;
    severity?: 'info' | 'warning' | 'error' | 'critical';
  } = {};

  if (typeof messageOrOptions === 'string') {
    message = messageOrOptions;
    opts = options ?? {};
  } else {
    message = workspaceIdOrMessage;
    opts = (messageOrOptions as typeof opts) ?? {};
  }

  const webhookUrl = process.env.SLACK_WEBHOOK_URL;
  if (!webhookUrl) {
    console.warn('[slack-alert] SLACK_WEBHOOK_URL not configured, skipping');
    return { sent: false };
  }

  const severityEmoji: Record<string, string> = {
    info: ':information_source:',
    warning: ':warning:',
    error: ':x:',
    critical: ':rotating_light:',
  };

  const emoji = severityEmoji[opts.severity ?? 'info'];

  const payload: Record<string, unknown> = {
    text: `${emoji} ${message}`,
    ...(opts.channel && { channel: opts.channel }),
  };

  if (opts.blocks && opts.blocks.length > 0) {
    payload.blocks = opts.blocks;
  }

  try {
    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      console.error(`[slack-alert] Webhook failed: ${response.status} ${response.statusText}`);
      return { sent: false };
    }

    return { sent: true };
  } catch (error) {
    console.error('[slack-alert] Failed:', error);
    return { sent: false };
  }
}

// ── Email Digest (Task 100) ─────────────────────────────────

export async function sendEmailDigest(
  workspaceId: string
): Promise<{ sent: boolean; digest: DigestData }> {
  const now = new Date();
  const startOfDay = new Date(now);
  startOfDay.setHours(0, 0, 0, 0);

  // Gather daily metrics
  const dailyMetrics = await prisma.metricSnapshot.aggregate({
    where: {
      workspaceId,
      date: { gte: startOfDay },
    },
    _sum: {
      spend: true,
      revenue: true,
      conversions: true,
    },
  });

  const totalSpend = Number(dailyMetrics._sum.spend ?? 0);
  const totalRevenue = Number(dailyMetrics._sum.revenue ?? 0);
  const overallROAS = totalSpend > 0 ? totalRevenue / totalSpend : 0;

  // Top winner
  const topWinnerVariant = await prisma.adVariant.findFirst({
    where: {
      workspaceId,
      isWinner: true,
      status: 'WINNER',
    },
    orderBy: { revenue: 'desc' },
    select: {
      headline: true,
      spend: true,
      revenue: true,
    },
  });

  const topWinner = topWinnerVariant
    ? {
        headline: topWinnerVariant.headline,
        roas:
          Number(topWinnerVariant.spend) > 0
            ? Number(topWinnerVariant.revenue) / Number(topWinnerVariant.spend)
            : 0,
        spend: Number(topWinnerVariant.spend),
      }
    : null;

  // Count kills and fatigue events today
  const killCount = await prisma.agentDecision.count({
    where: {
      workspaceId,
      decisionType: 'VARIANT_KILLED',
      createdAt: { gte: startOfDay },
    },
  });

  const fatigueCount = await prisma.fatigueEvent.count({
    where: {
      workspaceId,
      detectedAt: { gte: startOfDay },
    },
  });

  // New variants generated today
  const newVariantsGenerated = await prisma.adVariant.count({
    where: {
      workspaceId,
      createdAt: { gte: startOfDay },
    },
  });

  // Active campaigns
  const activeCampaigns = await prisma.campaign.count({
    where: { workspaceId, status: 'ACTIVE' },
  });

  // Decisions today
  const decisions = await prisma.agentDecision.findMany({
    where: {
      workspaceId,
      createdAt: { gte: startOfDay },
    },
    select: {
      decisionType: true,
      reason: true,
    },
    orderBy: { createdAt: 'desc' },
    take: 10,
  });

  const digest: DigestData = {
    totalSpend: Math.round(totalSpend * 100) / 100,
    totalRevenue: Math.round(totalRevenue * 100) / 100,
    overallROAS: Math.round(overallROAS * 100) / 100,
    topWinner,
    killCount,
    fatigueCount,
    newVariantsGenerated,
    activeCampaigns,
    decisionsToday: decisions.map((d) => ({
      type: d.decisionType,
      reason: d.reason,
    })),
  };

  // Send via email service (Resend or SendGrid)
  const emailSent = await sendDigestEmail_internal(workspaceId, digest);

  // Also send to Slack
  await sendSlackAlert(workspaceId, formatDigestForSlack(digest), {
    severity: 'info',
  });

  return { sent: emailSent, digest };
}

async function sendDigestEmail_internal(
  workspaceId: string,
  digest: DigestData
): Promise<boolean> {
  // Support both Resend and SendGrid
  const resendApiKey = process.env.RESEND_API_KEY;
  const sendgridKey = process.env.SENDGRID_API_KEY;

  // Get workspace members' emails
  const workspace = await prisma.workspace.findUniqueOrThrow({
    where: { id: workspaceId },
    select: {
      name: true,
      members: {
        where: { role: { in: ['OWNER', 'ADMIN'] } },
        select: {
          user: { select: { email: true, name: true } },
        },
      },
    },
  });

  const recipients = workspace.members.map((m) => m.user.email);
  if (recipients.length === 0) return false;

  const htmlContent = buildDigestHtml(workspace.name, digest);
  const subject = `${workspace.name} Daily Report — $${digest.totalSpend.toLocaleString()} spent, ${digest.overallROAS.toFixed(1)}x ROAS`;
  const fromEmail = process.env.EMAIL_FROM ?? 'ADLOOP <agent@adloop.ai>';

  if (resendApiKey) {
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${resendApiKey}`,
        },
        body: JSON.stringify({
          from: fromEmail,
          to: recipients,
          subject,
          html: htmlContent,
        }),
      });
      return response.ok;
    } catch (error) {
      console.error('[email-digest] Resend failed:', error);
      return false;
    }
  }

  if (sendgridKey) {
    let allSent = true;
    for (const email of recipients) {
      try {
        const response = await fetch('https://api.sendgrid.com/v3/mail/send', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${sendgridKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            personalizations: [{ to: [{ email }] }],
            from: { email: 'agent@adloop.ai', name: 'ADLOOP Agent' },
            subject,
            content: [{ type: 'text/html', value: htmlContent }],
          }),
        });
        if (!response.ok) allSent = false;
      } catch (err) {
        console.error(`[email-digest] SendGrid failed for ${email}:`, err);
        allSent = false;
      }
    }
    return allSent;
  }

  console.warn('[email-digest] No email provider configured (RESEND_API_KEY or SENDGRID_API_KEY)');
  return false;
}

function buildDigestHtml(workspaceName: string, digest: DigestData): string {
  const winnerSection = digest.topWinner
    ? `<tr><td style="padding:8px;font-weight:bold;">Top Winner</td><td style="padding:8px;">${digest.topWinner.headline} (${digest.topWinner.roas.toFixed(1)}x ROAS)</td></tr>`
    : '';

  const decisionsHtml = digest.decisionsToday
    .slice(0, 5)
    .map(
      (d) =>
        `<li><strong>${d.type}</strong>: ${d.reason.slice(0, 120)}${d.reason.length > 120 ? '...' : ''}</li>`
    )
    .join('');

  return `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"></head>
<body style="font-family:system-ui,-apple-system,sans-serif;max-width:600px;margin:0 auto;padding:20px;">
  <h2 style="color:#1a1a1a;">Daily Performance Report</h2>
  <p style="color:#666;">${workspaceName} &mdash; ${new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</p>

  <table style="width:100%;border-collapse:collapse;margin:20px 0;">
    <tr style="background:#f5f5f5;">
      <td style="padding:12px;font-weight:bold;">Ad Spend</td>
      <td style="padding:12px;font-size:18px;">$${digest.totalSpend.toLocaleString()}</td>
    </tr>
    <tr>
      <td style="padding:12px;font-weight:bold;">Revenue</td>
      <td style="padding:12px;font-size:18px;">$${digest.totalRevenue.toLocaleString()}</td>
    </tr>
    <tr style="background:#f5f5f5;">
      <td style="padding:12px;font-weight:bold;">ROAS</td>
      <td style="padding:12px;font-size:18px;color:${digest.overallROAS >= 2 ? '#16a34a' : digest.overallROAS >= 1 ? '#ca8a04' : '#dc2626'};">${digest.overallROAS.toFixed(2)}x</td>
    </tr>
    ${winnerSection}
    <tr>
      <td style="padding:12px;font-weight:bold;">Active Campaigns</td>
      <td style="padding:12px;">${digest.activeCampaigns}</td>
    </tr>
    <tr style="background:#f5f5f5;">
      <td style="padding:12px;font-weight:bold;">Variants Killed</td>
      <td style="padding:12px;">${digest.killCount}</td>
    </tr>
    <tr>
      <td style="padding:12px;font-weight:bold;">Fatigue Refreshes</td>
      <td style="padding:12px;">${digest.fatigueCount}</td>
    </tr>
    <tr style="background:#f5f5f5;">
      <td style="padding:12px;font-weight:bold;">New Variants</td>
      <td style="padding:12px;">${digest.newVariantsGenerated}</td>
    </tr>
  </table>

  ${decisionsHtml ? `<h3>Agent Decisions</h3><ul style="color:#444;">${decisionsHtml}</ul>` : ''}

  <p style="color:#999;font-size:12px;margin-top:30px;">Sent by ADLOOP. Manage notifications in your workspace settings.</p>
</body>
</html>`;
}

function formatDigestForSlack(digest: DigestData): string {
  const lines = [
    `*Daily Report*`,
    `Spend: $${digest.totalSpend.toLocaleString()} | Revenue: $${digest.totalRevenue.toLocaleString()} | ROAS: ${digest.overallROAS.toFixed(2)}x`,
    `Campaigns: ${digest.activeCampaigns} active | Kills: ${digest.killCount} | Fatigued: ${digest.fatigueCount} | New variants: ${digest.newVariantsGenerated}`,
  ];

  if (digest.topWinner) {
    lines.push(
      `Top winner: "${digest.topWinner.headline}" at ${digest.topWinner.roas.toFixed(1)}x ROAS`
    );
  }

  return lines.join('\n');
}

// ── Event-Specific Alerts ───────────────────────────────────

export async function notifyWinner(
  variant: Pick<AdVariant, 'id' | 'headline' | 'workspaceId' | 'spend' | 'revenue'>
): Promise<void> {
  const roas =
    Number(variant.spend) > 0
      ? Number(variant.revenue) / Number(variant.spend)
      : 0;

  await sendSlackAlert(
    variant.workspaceId,
    `Winner declared: "${variant.headline}" — ${roas.toFixed(1)}x ROAS, $${Number(variant.revenue).toFixed(0)} revenue. Scaling to 50% budget.`,
    { severity: 'info' }
  );
}

export async function notifyKill(
  variant: Pick<AdVariant, 'id' | 'headline' | 'workspaceId' | 'spend' | 'revenue' | 'consecutiveLowROAS'>
): Promise<void> {
  const roas =
    Number(variant.spend) > 0
      ? Number(variant.revenue) / Number(variant.spend)
      : 0;

  await sendSlackAlert(
    variant.workspaceId,
    `Variant killed: "${variant.headline}" — ${roas.toFixed(1)}x ROAS for ${variant.consecutiveLowROAS} consecutive cycles. Budget reallocated.`,
    { severity: 'warning' }
  );
}

export async function notifyAnomaly(
  workspaceId: string,
  details: AnomalyDetails
): Promise<void> {
  const typeLabels: Record<AnomalyDetails['type'], string> = {
    spend_spike: 'Spend Spike',
    roas_crash: 'ROAS Crash',
    ctr_drop: 'CTR Drop',
    zero_conversions: 'Zero Conversions',
  };

  const message = `Anomaly detected: ${typeLabels[details.type]} on ${details.entityType} "${details.entityName}" — ${details.metric}: expected ${details.expected.toFixed(2)}, actual ${details.actual.toFixed(2)}`;

  await sendSlackAlert(workspaceId, message, { severity: 'error' });

  // Log to DB
  await prisma.agentDecision.create({
    data: {
      workspaceId,
      decisionType: 'ANOMALY_DETECTED',
      severity: 'ERROR',
      entityType: details.entityType,
      entityId: details.entityId,
      reason: message,
      detailsJson: details as object,
    },
  });
}

// ── Anomaly Detection (Task 94) ─────────────────────────────

export async function detectAnomalies(
  workspaceId: string
): Promise<AnomalyDetails[]> {
  const config = await prisma.budgetConfig.findUnique({
    where: { workspaceId },
    select: { anomalyMultiplier: true, maxDailySpend: true },
  });

  const multiplier = config?.anomalyMultiplier ?? 2.0;
  const maxDailySpend = Number(config?.maxDailySpend ?? 1000);

  const anomalies: AnomalyDetails[] = [];

  // Get today's spend per campaign
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const todayMetrics = await prisma.metricSnapshot.groupBy({
    by: ['metaCampaignId'],
    where: {
      workspaceId,
      date: { gte: today },
      metaCampaignId: { not: null },
    },
    _sum: { spend: true, revenue: true, conversions: true, impressions: true, clicks: true },
  });

  // Get 7-day average per campaign for comparison
  const weekAgo = new Date(today);
  weekAgo.setDate(weekAgo.getDate() - 7);

  const avgMetrics = await prisma.metricSnapshot.groupBy({
    by: ['metaCampaignId'],
    where: {
      workspaceId,
      date: { gte: weekAgo, lt: today },
      metaCampaignId: { not: null },
    },
    _sum: { spend: true, revenue: true, conversions: true, impressions: true, clicks: true },
  });

  const avgMap = new Map(
    avgMetrics.map((m) => [
      m.metaCampaignId,
      {
        avgDailySpend: Number(m._sum.spend ?? 0) / 7,
        avgDailyRevenue: Number(m._sum.revenue ?? 0) / 7,
        avgDailyConversions: (m._sum.conversions ?? 0) / 7,
        avgDailyImpressions: (m._sum.impressions ?? 0) / 7,
        avgDailyClicks: (m._sum.clicks ?? 0) / 7,
      },
    ])
  );

  for (const todayRow of todayMetrics) {
    const campaignId = todayRow.metaCampaignId!;
    const avg = avgMap.get(campaignId);
    if (!avg) continue;

    const todaySpend = Number(todayRow._sum.spend ?? 0);
    const todayRevenue = Number(todayRow._sum.revenue ?? 0);
    const todayConversions = todayRow._sum.conversions ?? 0;

    // Get campaign name
    const campaign = await prisma.campaign.findFirst({
      where: { metaId: campaignId, workspaceId },
      select: { id: true, name: true },
    });

    const entityName = campaign?.name ?? campaignId;
    const entityId = campaign?.id ?? campaignId;

    // Check spend spike
    if (avg.avgDailySpend > 0 && todaySpend > avg.avgDailySpend * multiplier) {
      anomalies.push({
        type: 'spend_spike',
        metric: 'Daily Spend',
        expected: avg.avgDailySpend,
        actual: todaySpend,
        entityType: 'Campaign',
        entityId,
        entityName,
      });
    }

    // Check spend cap
    if (todaySpend > maxDailySpend) {
      anomalies.push({
        type: 'spend_spike',
        metric: 'Max Daily Spend Cap',
        expected: maxDailySpend,
        actual: todaySpend,
        entityType: 'Campaign',
        entityId,
        entityName,
      });
    }

    // Check ROAS crash
    const todayROAS = todaySpend > 0 ? todayRevenue / todaySpend : 0;
    const avgROAS =
      avg.avgDailySpend > 0 ? avg.avgDailyRevenue / avg.avgDailySpend : 0;
    if (avgROAS > 1 && todayROAS < avgROAS * 0.5) {
      anomalies.push({
        type: 'roas_crash',
        metric: 'ROAS',
        expected: avgROAS,
        actual: todayROAS,
        entityType: 'Campaign',
        entityId,
        entityName,
      });
    }

    // Check zero conversions with significant spend
    if (todaySpend > 50 && todayConversions === 0 && avg.avgDailyConversions > 1) {
      anomalies.push({
        type: 'zero_conversions',
        metric: 'Conversions',
        expected: avg.avgDailyConversions,
        actual: 0,
        entityType: 'Campaign',
        entityId,
        entityName,
      });
    }

    // Check CTR drop
    const todayClicks = todayRow._sum.clicks ?? 0;
    const todayImpressions = todayRow._sum.impressions ?? 0;
    const todayCTR =
      todayImpressions > 0 ? todayClicks / todayImpressions : 0;
    const avgCTR =
      avg.avgDailyImpressions > 0
        ? avg.avgDailyClicks / avg.avgDailyImpressions
        : 0;
    if (avgCTR > 0.005 && todayCTR < avgCTR * 0.5 && todayImpressions > 100) {
      anomalies.push({
        type: 'ctr_drop',
        metric: 'CTR',
        expected: avgCTR * 100,
        actual: todayCTR * 100,
        entityType: 'Campaign',
        entityId,
        entityName,
      });
    }
  }

  // Send alerts for all anomalies
  for (const anomaly of anomalies) {
    await notifyAnomaly(workspaceId, anomaly);
  }

  return anomalies;
}
