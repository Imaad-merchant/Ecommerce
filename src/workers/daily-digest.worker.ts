import { Worker, Job } from 'bullmq';
import { PrismaClient } from '@prisma/client';
import { connection } from './queues';

const prisma = new PrismaClient();

/**
 * Daily Digest Worker
 *
 * Task 100: Send daily email with yesterday's spend, ROAS, top winner, kills.
 * Runs daily at 8am.
 */

export function createDailyDigestWorker() {
  const worker = new Worker(
    'daily-digest',
    async (job: Job) => {
      console.log(`[daily-digest] Generating digests, job ${job.id}`);

      const workspaces = await prisma.workspace.findMany({
        where: { agentEnabled: true },
        select: { id: true, name: true, timezone: true },
        // Only workspaces with active subscriptions
      });

      let sent = 0;

      for (const workspace of workspaces) {
        try {
          await generateAndSendDigest(workspace.id, workspace.name);
          sent++;
        } catch (err) {
          console.error(`[daily-digest] Error for workspace ${workspace.id}:`, err);
        }
      }

      return { sent, total: workspaces.length };
    },
    {
      connection,
      concurrency: 5,
    }
  );

  worker.on('failed', (job, err) => {
    console.error(`[daily-digest] Job ${job?.id} failed:`, err.message);
  });

  return worker;
}

async function generateAndSendDigest(workspaceId: string, workspaceName: string) {
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  yesterday.setHours(0, 0, 0, 0);

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  // Yesterday's aggregate metrics
  const metrics = await prisma.metricSnapshot.aggregate({
    where: {
      workspaceId,
      date: { gte: yesterday, lt: today },
    },
    _sum: {
      spend: true,
      revenue: true,
      impressions: true,
      clicks: true,
      conversions: true,
    },
  });

  const spend = Number(metrics._sum.spend ?? 0);
  const revenue = Number(metrics._sum.revenue ?? 0);
  const roas = spend > 0 ? revenue / spend : 0;
  const conversions = metrics._sum.conversions ?? 0;

  // Top performing variant (winner)
  const topVariant = await prisma.adVariant.findFirst({
    where: {
      workspaceId,
      status: { in: ['ACTIVE', 'WINNER'] },
      impressions: { gt: 0 },
    },
    orderBy: { revenue: 'desc' },
    select: {
      id: true,
      headline: true,
      angle: true,
      impressions: true,
      clicks: true,
      conversions: true,
      spend: true,
      revenue: true,
    },
  });

  // Variants killed yesterday
  const killDecisions = await prisma.agentDecision.findMany({
    where: {
      workspaceId,
      decisionType: 'VARIANT_KILLED',
      createdAt: { gte: yesterday, lt: today },
    },
    select: {
      entityId: true,
      reason: true,
    },
  });

  // Fatigue events yesterday
  const fatigueEvents = await prisma.fatigueEvent.count({
    where: {
      workspaceId,
      detectedAt: { gte: yesterday, lt: today },
    },
  });

  // New winners promoted yesterday
  const winnerDecisions = await prisma.agentDecision.findMany({
    where: {
      workspaceId,
      decisionType: 'VARIANT_WINNER',
      createdAt: { gte: yesterday, lt: today },
    },
    select: {
      entityId: true,
      reason: true,
    },
  });

  // Anomalies detected
  const anomalies = await prisma.agentDecision.count({
    where: {
      workspaceId,
      decisionType: 'ANOMALY_DETECTED',
      createdAt: { gte: yesterday, lt: today },
    },
  });

  // Build digest content
  const digest = {
    workspace: workspaceName,
    date: yesterday.toISOString().split('T')[0],
    overview: {
      spend: spend.toFixed(2),
      revenue: revenue.toFixed(2),
      roas: roas.toFixed(2),
      conversions,
    },
    topWinner: topVariant
      ? {
          headline: topVariant.headline,
          angle: topVariant.angle,
          roas: Number(topVariant.spend) > 0
            ? (Number(topVariant.revenue) / Number(topVariant.spend)).toFixed(2)
            : '0',
          conversions: topVariant.conversions,
        }
      : null,
    kills: killDecisions.length,
    killReasons: killDecisions.map((d) => d.reason),
    newWinners: winnerDecisions.length,
    fatigueEvents,
    anomalies,
  };

  // Get workspace members to email
  const members = await prisma.workspaceMember.findMany({
    where: { workspaceId, role: { in: ['OWNER', 'ADMIN'] } },
    include: { user: { select: { email: true, name: true } } },
  });

  // Send the email (using a transactional email service)
  // In production, this would call SendGrid/Resend/Postmark
  for (const member of members) {
    await sendDigestEmail(member.user.email, member.user.name, digest);
  }

  console.log(`[daily-digest] Sent digest for ${workspaceName}: $${spend.toFixed(2)} spend, ${roas.toFixed(2)}x ROAS`);
}

async function sendDigestEmail(
  email: string,
  name: string | null,
  digest: {
    workspace: string;
    date: string;
    overview: { spend: string; revenue: string; roas: string; conversions: number };
    topWinner: { headline: string; angle: string; roas: string; conversions: number } | null;
    kills: number;
    killReasons: string[];
    newWinners: number;
    fatigueEvents: number;
    anomalies: number;
  }
) {
  // Build email HTML
  const subject = `ADLOOP Daily Digest - ${digest.workspace} - ${digest.date}`;

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto;">
      <h2 style="color: #1a1a1a;">Daily Performance Digest</h2>
      <p style="color: #666;">Hi ${name || 'there'}, here's your ${digest.workspace} summary for ${digest.date}.</p>

      <div style="background: #f8f9fa; border-radius: 8px; padding: 20px; margin: 16px 0;">
        <h3 style="margin-top: 0;">Overview</h3>
        <table style="width: 100%; border-collapse: collapse;">
          <tr>
            <td style="padding: 8px 0;"><strong>Spend:</strong></td>
            <td style="text-align: right;">$${digest.overview.spend}</td>
          </tr>
          <tr>
            <td style="padding: 8px 0;"><strong>Revenue:</strong></td>
            <td style="text-align: right;">$${digest.overview.revenue}</td>
          </tr>
          <tr>
            <td style="padding: 8px 0;"><strong>ROAS:</strong></td>
            <td style="text-align: right;">${digest.overview.roas}x</td>
          </tr>
          <tr>
            <td style="padding: 8px 0;"><strong>Conversions:</strong></td>
            <td style="text-align: right;">${digest.overview.conversions}</td>
          </tr>
        </table>
      </div>

      ${digest.topWinner ? `
      <div style="background: #e8f5e9; border-radius: 8px; padding: 20px; margin: 16px 0;">
        <h3 style="margin-top: 0;">Top Performer</h3>
        <p><strong>"${digest.topWinner.headline}"</strong> (${digest.topWinner.angle})</p>
        <p>ROAS: ${digest.topWinner.roas}x | Conversions: ${digest.topWinner.conversions}</p>
      </div>
      ` : ''}

      <div style="background: #f8f9fa; border-radius: 8px; padding: 20px; margin: 16px 0;">
        <h3 style="margin-top: 0;">Agent Activity</h3>
        <ul style="padding-left: 20px;">
          <li>${digest.newWinners} new winner(s) promoted</li>
          <li>${digest.kills} variant(s) killed</li>
          <li>${digest.fatigueEvents} fatigue event(s) detected</li>
          ${digest.anomalies > 0 ? `<li style="color: #d32f2f;"><strong>${digest.anomalies} anomaly alert(s)</strong></li>` : ''}
        </ul>
      </div>

      <p style="color: #999; font-size: 12px; margin-top: 32px;">
        This is an automated digest from ADLOOP. Log in to your dashboard for full details.
      </p>
    </div>
  `;

  // In production: call email API
  // For now, log the digest
  if (process.env.RESEND_API_KEY) {
    try {
      await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: 'ADLOOP <digest@adloop.ai>',
          to: email,
          subject,
          html,
        }),
      });
    } catch (err) {
      console.error(`[daily-digest] Failed to send email to ${email}:`, err);
    }
  } else {
    console.log(`[daily-digest] Would send to ${email}: ${subject}`);
  }
}
