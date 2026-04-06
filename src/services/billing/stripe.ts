/**
 * Stripe Billing Service - Checkout, webhooks, usage tracking
 * Tasks 9-10
 */

import { prisma } from '@/lib/db';
import Stripe from 'stripe';
import type { Plan, SubStatus } from '@prisma/client';

// ── Stripe Client ───────────────────────────────────────────

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: '2024-11-20.acacia' as Stripe.LatestApiVersion,
});

// ── Plan Configuration ──────────────────────────────────────

const PLAN_CONFIG: Record<
  Plan,
  {
    name: string;
    priceId: string;
    amount: number;
    type: 'fixed' | 'metered';
    description: string;
  }
> = {
  STARTER: {
    name: 'Starter',
    priceId: process.env.STRIPE_STARTER_PRICE_ID ?? '',
    amount: 29900, // $299/mo in cents
    type: 'fixed',
    description: 'Up to $10k/mo ad spend, 1 workspace',
  },
  GROWTH: {
    name: 'Growth',
    priceId: process.env.STRIPE_GROWTH_PRICE_ID ?? '',
    amount: 79900, // $799/mo in cents
    type: 'fixed',
    description: 'Up to $50k/mo ad spend, 3 workspaces',
  },
  SCALE: {
    name: 'Scale',
    priceId: process.env.STRIPE_SCALE_PRICE_ID ?? '',
    amount: 0, // % of ad spend
    type: 'metered',
    description: 'Unlimited ad spend, % of ad spend pricing',
  },
};

// ── Create Checkout Session ─────────────────────────────────

export async function createCheckoutSession(
  workspaceId: string,
  plan: Plan,
  options: {
    successUrl?: string;
    cancelUrl?: string;
    trialDays?: number;
  } = {}
): Promise<{ sessionId: string; url: string }> {
  const workspace = await prisma.workspace.findUniqueOrThrow({
    where: { id: workspaceId },
    select: {
      id: true,
      name: true,
      subscription: {
        select: {
          stripeCustomerId: true,
        },
      },
    },
  });

  const planConfig = PLAN_CONFIG[plan];
  if (!planConfig.priceId) {
    throw new Error(`Stripe price ID not configured for plan: ${plan}`);
  }

  const baseUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';
  const successUrl =
    options.successUrl ?? `${baseUrl}/dashboard/settings/billing?success=true`;
  const cancelUrl =
    options.cancelUrl ?? `${baseUrl}/dashboard/settings/billing?canceled=true`;

  // Get or create Stripe customer
  let customerId = workspace.subscription?.stripeCustomerId;

  if (!customerId) {
    const customer = await stripe.customers.create({
      metadata: {
        workspaceId,
        workspaceName: workspace.name,
      },
    });
    customerId = customer.id;
  }

  const sessionParams: Stripe.Checkout.SessionCreateParams = {
    customer: customerId,
    mode: 'subscription',
    payment_method_types: ['card'],
    line_items: [
      {
        price: planConfig.priceId,
        quantity: 1,
      },
    ],
    success_url: successUrl,
    cancel_url: cancelUrl,
    metadata: {
      workspaceId,
      plan,
    },
    subscription_data: {
      metadata: {
        workspaceId,
        plan,
      },
      ...(options.trialDays && {
        trial_period_days: options.trialDays,
      }),
    },
    allow_promotion_codes: true,
    billing_address_collection: 'required',
    tax_id_collection: { enabled: true },
  };

  const session = await stripe.checkout.sessions.create(sessionParams);

  return {
    sessionId: session.id,
    url: session.url ?? '',
  };
}

// ── Handle Webhook Events ───────────────────────────────────

export async function handleWebhook(
  event: Stripe.Event
): Promise<{ handled: boolean; type: string }> {
  switch (event.type) {
    case 'checkout.session.completed':
      await handleCheckoutCompleted(
        event.data.object as Stripe.Checkout.Session
      );
      break;

    case 'invoice.paid':
      await handleInvoicePaid(event.data.object as Stripe.Invoice);
      break;

    case 'invoice.payment_failed':
      await handleInvoicePaymentFailed(event.data.object as Stripe.Invoice);
      break;

    case 'customer.subscription.updated':
      await handleSubscriptionUpdated(
        event.data.object as Stripe.Subscription
      );
      break;

    case 'customer.subscription.deleted':
      await handleSubscriptionDeleted(
        event.data.object as Stripe.Subscription
      );
      break;

    default:
      return { handled: false, type: event.type };
  }

  return { handled: true, type: event.type };
}

async function handleCheckoutCompleted(
  session: Stripe.Checkout.Session
): Promise<void> {
  const workspaceId = session.metadata?.workspaceId;
  const plan = session.metadata?.plan as Plan | undefined;

  if (!workspaceId || !plan) {
    throw new Error('Missing workspaceId or plan in checkout session metadata');
  }

  // Retrieve the subscription
  const subscriptionId =
    typeof session.subscription === 'string'
      ? session.subscription
      : session.subscription?.id;

  if (!subscriptionId) {
    throw new Error('No subscription ID found in checkout session');
  }

  const subscription = await stripe.subscriptions.retrieve(subscriptionId);

  const customerId =
    typeof session.customer === 'string'
      ? session.customer
      : session.customer?.id ?? '';

  await prisma.subscription.upsert({
    where: { workspaceId },
    create: {
      workspaceId,
      stripeCustomerId: customerId,
      stripeSubId: subscriptionId,
      stripePriceId: subscription.items.data[0]?.price.id,
      plan,
      status: subscription.status === 'trialing' ? 'TRIALING' : 'ACTIVE',
      currentPeriodStart: new Date(subscription.current_period_start * 1000),
      currentPeriodEnd: new Date(subscription.current_period_end * 1000),
      trialEndsAt: subscription.trial_end
        ? new Date(subscription.trial_end * 1000)
        : null,
    },
    update: {
      stripeCustomerId: customerId,
      stripeSubId: subscriptionId,
      stripePriceId: subscription.items.data[0]?.price.id,
      plan,
      status: subscription.status === 'trialing' ? 'TRIALING' : 'ACTIVE',
      currentPeriodStart: new Date(subscription.current_period_start * 1000),
      currentPeriodEnd: new Date(subscription.current_period_end * 1000),
      trialEndsAt: subscription.trial_end
        ? new Date(subscription.trial_end * 1000)
        : null,
    },
  });

  // Log activity
  await prisma.activityLog.create({
    data: {
      workspaceId,
      actor: 'system',
      action: 'subscription.created',
      severity: 'INFO',
      details: { plan, subscriptionId },
    },
  });
}

async function handleInvoicePaid(invoice: Stripe.Invoice): Promise<void> {
  const subscriptionId =
    typeof invoice.subscription === 'string'
      ? invoice.subscription
      : invoice.subscription?.id;

  if (!subscriptionId) return;

  const subscription = await prisma.subscription.findUnique({
    where: { stripeSubId: subscriptionId },
    select: { workspaceId: true },
  });

  if (!subscription) return;

  // Update subscription status
  await prisma.subscription.update({
    where: { stripeSubId: subscriptionId },
    data: { status: 'ACTIVE' },
  });

  await prisma.activityLog.create({
    data: {
      workspaceId: subscription.workspaceId,
      actor: 'system',
      action: 'invoice.paid',
      severity: 'INFO',
      details: {
        invoiceId: invoice.id,
        amount: invoice.amount_paid,
        currency: invoice.currency,
      },
    },
  });
}

async function handleInvoicePaymentFailed(
  invoice: Stripe.Invoice
): Promise<void> {
  const subscriptionId =
    typeof invoice.subscription === 'string'
      ? invoice.subscription
      : invoice.subscription?.id;

  if (!subscriptionId) return;

  const subscription = await prisma.subscription.findUnique({
    where: { stripeSubId: subscriptionId },
    select: { workspaceId: true },
  });

  if (!subscription) return;

  await prisma.subscription.update({
    where: { stripeSubId: subscriptionId },
    data: { status: 'PAST_DUE' },
  });

  await prisma.activityLog.create({
    data: {
      workspaceId: subscription.workspaceId,
      actor: 'system',
      action: 'invoice.payment_failed',
      severity: 'ERROR',
      details: {
        invoiceId: invoice.id,
        amount: invoice.amount_due,
      },
    },
  });
}

async function handleSubscriptionUpdated(
  sub: Stripe.Subscription
): Promise<void> {
  const existing = await prisma.subscription.findUnique({
    where: { stripeSubId: sub.id },
  });

  if (!existing) return;

  const statusMap: Record<string, SubStatus> = {
    active: 'ACTIVE',
    trialing: 'TRIALING',
    past_due: 'PAST_DUE',
    canceled: 'CANCELED',
    paused: 'PAUSED',
  };

  await prisma.subscription.update({
    where: { stripeSubId: sub.id },
    data: {
      status: statusMap[sub.status] ?? 'ACTIVE',
      currentPeriodStart: new Date(sub.current_period_start * 1000),
      currentPeriodEnd: new Date(sub.current_period_end * 1000),
      cancelAtPeriodEnd: sub.cancel_at_period_end,
      stripePriceId: sub.items.data[0]?.price.id,
    },
  });
}

async function handleSubscriptionDeleted(
  sub: Stripe.Subscription
): Promise<void> {
  const existing = await prisma.subscription.findUnique({
    where: { stripeSubId: sub.id },
    select: { workspaceId: true },
  });

  if (!existing) return;

  await prisma.subscription.update({
    where: { stripeSubId: sub.id },
    data: { status: 'CANCELED' },
  });

  // Disable agent when subscription canceled
  await prisma.workspace.update({
    where: { id: existing.workspaceId },
    data: {
      agentEnabled: false,
      agentPaused: true,
    },
  });

  await prisma.activityLog.create({
    data: {
      workspaceId: existing.workspaceId,
      actor: 'system',
      action: 'subscription.canceled',
      severity: 'WARNING',
      details: { subscriptionId: sub.id },
    },
  });
}

// ── Usage Tracking ──────────────────────────────────────────

export async function trackUsage(
  workspaceId: string
): Promise<{
  month: string;
  adSpend: number;
  revenue: number;
  variantsGen: number;
  apiCalls: number;
}> {
  const month = new Date().toISOString().slice(0, 7); // "2026-04"

  // Calculate current month's ad spend from MetricSnapshot
  const startOfMonth = new Date(`${month}-01T00:00:00.000Z`);
  const endOfMonth = new Date(startOfMonth);
  endOfMonth.setMonth(endOfMonth.getMonth() + 1);

  const monthlyMetrics = await prisma.metricSnapshot.aggregate({
    where: {
      workspaceId,
      date: {
        gte: startOfMonth,
        lt: endOfMonth,
      },
    },
    _sum: {
      spend: true,
      revenue: true,
    },
  });

  const adSpend = Number(monthlyMetrics._sum.spend ?? 0);
  const revenue = Number(monthlyMetrics._sum.revenue ?? 0);

  const record = await prisma.usageRecord.upsert({
    where: { workspaceId_month: { workspaceId, month } },
    create: {
      workspaceId,
      month,
      adSpend,
      revenue,
    },
    update: {
      adSpend,
      revenue,
    },
  });

  // For Scale plan: report usage to Stripe
  const subscription = await prisma.subscription.findUnique({
    where: { workspaceId },
    select: { plan: true, stripeSubId: true },
  });

  if (subscription?.plan === 'SCALE' && subscription.stripeSubId) {
    const sub = await stripe.subscriptions.retrieve(subscription.stripeSubId);
    const meteredItem = sub.items.data.find(
      (item) => item.price.recurring?.usage_type === 'metered'
    );

    if (meteredItem) {
      // Report ad spend in cents
      await stripe.subscriptionItems.createUsageRecord(meteredItem.id, {
        quantity: Math.round(adSpend * 100),
        timestamp: Math.floor(Date.now() / 1000),
        action: 'set',
      });
    }
  }

  return {
    month,
    adSpend: Math.round(adSpend * 100) / 100,
    revenue: Math.round(revenue * 100) / 100,
    variantsGen: record.variantsGen,
    apiCalls: record.apiCalls,
  };
}

// ── Helpers ─────────────────────────────────────────────────

export async function createBillingPortalSession(
  workspaceId: string,
  returnUrl?: string
): Promise<{ url: string }> {
  const subscription = await prisma.subscription.findUnique({
    where: { workspaceId },
    select: { stripeCustomerId: true },
  });

  if (!subscription?.stripeCustomerId) {
    throw new Error('No Stripe customer found for workspace');
  }

  const baseUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';

  const session = await stripe.billingPortal.sessions.create({
    customer: subscription.stripeCustomerId,
    return_url: returnUrl ?? `${baseUrl}/dashboard/settings/billing`,
  });

  return { url: session.url };
}

export function constructWebhookEvent(
  body: string | Buffer,
  signature: string
): Stripe.Event {
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!webhookSecret) {
    throw new Error('STRIPE_WEBHOOK_SECRET is not configured');
  }

  return stripe.webhooks.constructEvent(body, signature, webhookSecret);
}
