import { NextRequest } from 'next/server';
import Stripe from 'stripe';
import { prisma } from '@/lib/db';

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: '2024-06-20' as Stripe.LatestApiVersion,
});

// ── POST /api/billing/webhook ──────────────────────────────────
// Handle Stripe webhook events
export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    const sig = req.headers.get('stripe-signature');

    if (!sig) {
      return new Response('Missing stripe-signature header', { status: 400 });
    }

    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
    if (!webhookSecret) {
      console.error('[Stripe webhook] STRIPE_WEBHOOK_SECRET not configured');
      return new Response('Webhook secret not configured', { status: 500 });
    }

    let event: Stripe.Event;
    try {
      event = stripe.webhooks.constructEvent(rawBody, sig, webhookSecret);
    } catch (err) {
      console.error('[Stripe webhook] Signature verification failed:', err);
      return new Response('Invalid signature', { status: 400 });
    }

    switch (event.type) {
      case 'checkout.session.completed':
        await handleCheckoutCompleted(event.data.object as Stripe.Checkout.Session);
        break;

      case 'invoice.paid':
        await handleInvoicePaid(event.data.object as Stripe.Invoice);
        break;

      case 'customer.subscription.updated':
        await handleSubscriptionUpdated(event.data.object as Stripe.Subscription);
        break;

      case 'customer.subscription.deleted':
        await handleSubscriptionDeleted(event.data.object as Stripe.Subscription);
        break;

      default:
        console.log(`[Stripe webhook] Unhandled event: ${event.type}`);
    }

    return new Response('OK', { status: 200 });
  } catch (err) {
    console.error('[POST /api/billing/webhook]', err);
    return new Response('Webhook handler error', { status: 500 });
  }
}

async function handleCheckoutCompleted(session: Stripe.Checkout.Session) {
  const workspaceId = session.metadata?.workspaceId;
  const plan = session.metadata?.plan as 'STARTER' | 'GROWTH' | 'SCALE' | undefined;

  if (!workspaceId) {
    console.error('[Stripe] checkout.session.completed missing workspaceId');
    return;
  }

  const subscriptionId = session.subscription as string;
  if (!subscriptionId) return;

  // Fetch the full subscription from Stripe
  const stripeSub = await stripe.subscriptions.retrieve(subscriptionId);

  await prisma.subscription.upsert({
    where: { workspaceId },
    create: {
      workspaceId,
      stripeCustomerId: session.customer as string,
      stripeSubId: subscriptionId,
      stripePriceId: stripeSub.items.data[0]?.price.id,
      plan: plan || 'STARTER',
      status: stripeSub.status === 'trialing' ? 'TRIALING' : 'ACTIVE',
      currentPeriodStart: new Date(stripeSub.current_period_start * 1000),
      currentPeriodEnd: new Date(stripeSub.current_period_end * 1000),
      trialEndsAt: stripeSub.trial_end ? new Date(stripeSub.trial_end * 1000) : null,
    },
    update: {
      stripeCustomerId: session.customer as string,
      stripeSubId: subscriptionId,
      stripePriceId: stripeSub.items.data[0]?.price.id,
      plan: plan || undefined,
      status: stripeSub.status === 'trialing' ? 'TRIALING' : 'ACTIVE',
      currentPeriodStart: new Date(stripeSub.current_period_start * 1000),
      currentPeriodEnd: new Date(stripeSub.current_period_end * 1000),
      trialEndsAt: stripeSub.trial_end ? new Date(stripeSub.trial_end * 1000) : null,
    },
  });

  await prisma.activityLog.create({
    data: {
      workspaceId,
      actor: 'system',
      action: 'billing.checkout_completed',
      details: { plan, subscriptionId },
    },
  });
}

async function handleInvoicePaid(invoice: Stripe.Invoice) {
  const subscriptionId = invoice.subscription as string;
  if (!subscriptionId) return;

  const subscription = await prisma.subscription.findUnique({
    where: { stripeSubId: subscriptionId },
  });

  if (!subscription) return;

  // Update status to ACTIVE if it was trialing or past_due
  if (subscription.status !== 'ACTIVE') {
    await prisma.subscription.update({
      where: { stripeSubId: subscriptionId },
      data: { status: 'ACTIVE' },
    });
  }

  await prisma.activityLog.create({
    data: {
      workspaceId: subscription.workspaceId,
      actor: 'system',
      action: 'billing.invoice_paid',
      details: {
        invoiceId: invoice.id,
        amountPaid: invoice.amount_paid,
        currency: invoice.currency,
      },
    },
  });
}

async function handleSubscriptionUpdated(sub: Stripe.Subscription) {
  const subscription = await prisma.subscription.findUnique({
    where: { stripeSubId: sub.id },
  });

  if (!subscription) return;

  const statusMap: Record<string, string> = {
    active: 'ACTIVE',
    trialing: 'TRIALING',
    past_due: 'PAST_DUE',
    canceled: 'CANCELED',
    paused: 'PAUSED',
  };

  await prisma.subscription.update({
    where: { stripeSubId: sub.id },
    data: {
      status: (statusMap[sub.status] || 'ACTIVE') as any,
      stripePriceId: sub.items.data[0]?.price.id,
      currentPeriodStart: new Date(sub.current_period_start * 1000),
      currentPeriodEnd: new Date(sub.current_period_end * 1000),
      cancelAtPeriodEnd: sub.cancel_at_period_end,
      trialEndsAt: sub.trial_end ? new Date(sub.trial_end * 1000) : null,
    },
  });
}

async function handleSubscriptionDeleted(sub: Stripe.Subscription) {
  const subscription = await prisma.subscription.findUnique({
    where: { stripeSubId: sub.id },
  });

  if (!subscription) return;

  await prisma.subscription.update({
    where: { stripeSubId: sub.id },
    data: { status: 'CANCELED', cancelAtPeriodEnd: false },
  });

  // Disable agent when subscription is canceled
  await prisma.workspace.update({
    where: { id: subscription.workspaceId },
    data: { agentEnabled: false },
  });

  await prisma.activityLog.create({
    data: {
      workspaceId: subscription.workspaceId,
      actor: 'system',
      action: 'billing.subscription_canceled',
      severity: 'WARNING',
    },
  });
}
