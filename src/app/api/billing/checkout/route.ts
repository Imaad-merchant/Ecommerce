import { NextRequest } from 'next/server';
import { z } from 'zod';
import Stripe from 'stripe';
import { prisma } from '@/lib/db';
import { requireWorkspace, apiSuccess, apiError } from '@/lib/api';

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: '2024-06-20' as Stripe.LatestApiVersion,
});

const PRICE_MAP: Record<string, string> = {
  STARTER: process.env.STRIPE_PRICE_STARTER!,
  GROWTH: process.env.STRIPE_PRICE_GROWTH!,
  SCALE: process.env.STRIPE_PRICE_SCALE!,
};

const CheckoutSchema = z.object({
  plan: z.enum(['STARTER', 'GROWTH', 'SCALE']),
  successUrl: z.string().url().optional(),
  cancelUrl: z.string().url().optional(),
});

// ── POST /api/billing/checkout ─────────────────────────────────
// Create a Stripe checkout session for the selected plan
export async function POST(req: NextRequest) {
  try {
    const session = await requireWorkspace();
    const body = await req.json();
    const parsed = CheckoutSchema.safeParse(body);

    if (!parsed.success) {
      return apiError('Validation failed', 400, { issues: parsed.error.issues });
    }

    const { plan, successUrl, cancelUrl } = parsed.data;
    const workspaceId = session.user.workspaceId;
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3001';

    const priceId = PRICE_MAP[plan];
    if (!priceId) {
      return apiError(`Price not configured for plan: ${plan}`, 500);
    }

    // Get or create Stripe customer
    let subscription = await prisma.subscription.findUnique({
      where: { workspaceId },
    });

    let customerId = subscription?.stripeCustomerId;

    if (!customerId) {
      const workspace = await prisma.workspace.findUnique({
        where: { id: workspaceId },
        select: { name: true },
      });

      const customer = await stripe.customers.create({
        email: session.user.email,
        name: workspace?.name || undefined,
        metadata: { workspaceId },
      });

      customerId = customer.id;

      // Create subscription record if it doesn't exist
      if (!subscription) {
        subscription = await prisma.subscription.create({
          data: {
            workspaceId,
            stripeCustomerId: customerId,
            plan: 'STARTER',
            status: 'TRIALING',
          },
        });
      } else {
        await prisma.subscription.update({
          where: { workspaceId },
          data: { stripeCustomerId: customerId },
        });
      }
    }

    // Create checkout session
    const checkoutSession = await stripe.checkout.sessions.create({
      customer: customerId,
      mode: 'subscription',
      payment_method_types: ['card'],
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: successUrl || `${appUrl}/settings/billing?success=true&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: cancelUrl || `${appUrl}/settings/billing?canceled=true`,
      subscription_data: {
        trial_period_days: plan === 'STARTER' ? 14 : undefined,
        metadata: { workspaceId, plan },
      },
      metadata: { workspaceId, plan },
      allow_promotion_codes: true,
    });

    return apiSuccess({ url: checkoutSession.url, sessionId: checkoutSession.id });
  } catch (err) {
    if (err instanceof Response || (err && typeof err === 'object' && 'status' in err)) return err as Response;
    console.error('[POST /api/billing/checkout]', err);
    return apiError('Failed to create checkout session', 500);
  }
}
