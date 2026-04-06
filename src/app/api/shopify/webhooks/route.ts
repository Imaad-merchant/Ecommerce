import { NextRequest } from 'next/server';
import { createHmac } from 'crypto';
import { prisma } from '@/lib/db';
import { apiError } from '@/lib/api';

// ── POST /api/shopify/webhooks ─────────────────────────────────
// Handle Shopify webhooks: orders/create, orders/updated
// Verifies HMAC, processes order with attribution matching
export async function POST(req: NextRequest) {
  try {
    const secret = process.env.SHOPIFY_WEBHOOK_SECRET || process.env.SHOPIFY_API_SECRET;
    if (!secret) {
      return apiError('Webhook secret not configured', 500);
    }

    // Read raw body for HMAC verification
    const rawBody = await req.text();
    const hmacHeader = req.headers.get('x-shopify-hmac-sha256');

    if (!hmacHeader) {
      return apiError('Missing HMAC header', 401);
    }

    // Verify HMAC-SHA256
    const computedHmac = createHmac('sha256', secret)
      .update(rawBody)
      .digest('base64');

    if (computedHmac !== hmacHeader) {
      return apiError('Invalid HMAC signature', 401);
    }

    const topic = req.headers.get('x-shopify-topic');
    const shopDomain = req.headers.get('x-shopify-shop-domain');

    if (!topic || !shopDomain) {
      return apiError('Missing Shopify headers', 400);
    }

    const payload = JSON.parse(rawBody) as Record<string, unknown>;

    // Find workspace by shop domain
    const workspace = await prisma.workspace.findUnique({
      where: { shopifyDomain: shopDomain },
    });

    if (!workspace) {
      console.warn(`[webhook] No workspace for shop: ${shopDomain}`);
      return new Response('OK', { status: 200 }); // Acknowledge but skip
    }

    // Store raw webhook event
    await prisma.webhookEvent.create({
      data: {
        workspaceId: workspace.id,
        source: 'shopify',
        topic,
        payload: payload as any,
      },
    });

    // Process based on topic
    switch (topic) {
      case 'orders/create':
      case 'orders/updated':
        await processOrder(workspace.id, payload);
        break;
      default:
        console.log(`[webhook] Unhandled topic: ${topic}`);
    }

    return new Response('OK', { status: 200 });
  } catch (err) {
    console.error('[POST /api/shopify/webhooks]', err);
    // Always return 200 to prevent Shopify from retrying indefinitely
    return new Response('OK', { status: 200 });
  }
}

async function processOrder(workspaceId: string, payload: Record<string, unknown>) {
  const shopifyId = String(payload.id);
  const orderNumber = String(payload.order_number ?? payload.name ?? '');

  // Extract UTM parameters from landing_site or referring_site
  const landingSite = (payload.landing_site as string) || '';
  const referringSite = (payload.referring_site as string) || '';
  const noteAttributes = (payload.note_attributes as Array<{ name: string; value: string }>) || [];

  let utmSource: string | null = null;
  let utmMedium: string | null = null;
  let utmCampaign: string | null = null;
  let utmContent: string | null = null;
  let utmTerm: string | null = null;
  let fbclid: string | null = null;

  // Parse UTM from landing site URL
  try {
    const url = new URL(landingSite, 'https://placeholder.com');
    utmSource = url.searchParams.get('utm_source');
    utmMedium = url.searchParams.get('utm_medium');
    utmCampaign = url.searchParams.get('utm_campaign');
    utmContent = url.searchParams.get('utm_content');
    utmTerm = url.searchParams.get('utm_term');
    fbclid = url.searchParams.get('fbclid');
  } catch {
    // Non-URL landing site, check note attributes
  }

  // Also check note_attributes for UTM data (Task 13 pixel integration)
  for (const attr of noteAttributes) {
    if (attr.name === '_fbclid' || attr.name === 'fbclid') fbclid = attr.value;
    if (attr.name === '_utm_source') utmSource = attr.value;
    if (attr.name === '_utm_medium') utmMedium = attr.value;
    if (attr.name === '_utm_campaign') utmCampaign = attr.value;
    if (attr.name === '_utm_content') utmContent = attr.value;
  }

  // Customer info
  const customer = payload.customer as Record<string, unknown> | null;
  const customerEmail = (payload.email as string) || (customer?.email as string) || null;
  const customerId = customer?.id ? String(customer.id) : null;

  // Check if customer is new (Task 76)
  let isNewCustomer = true;
  if (customerEmail) {
    const previousOrders = await prisma.order.count({
      where: { workspaceId, customerEmail, shopifyId: { not: shopifyId } },
    });
    isNewCustomer = previousOrders === 0;
  }

  // Calculate total cost (COGS)
  const lineItems = (payload.line_items as Array<Record<string, unknown>>) || [];
  let totalCost = 0;
  const orderItems: Array<{
    title: string;
    quantity: number;
    price: number;
    cost: number | null;
    shopifyProductId: string | null;
  }> = [];

  for (const item of lineItems) {
    const productId = item.product_id ? String(item.product_id) : null;
    let itemCost: number | null = null;

    if (productId) {
      const product = await prisma.product.findFirst({
        where: { workspaceId, shopifyId: productId },
        select: { id: true, costPerItem: true },
      });
      if (product?.costPerItem) {
        itemCost = Number(product.costPerItem) * (item.quantity as number);
        totalCost += itemCost;
      }
    }

    orderItems.push({
      title: item.title as string,
      quantity: item.quantity as number,
      price: parseFloat(item.price as string),
      cost: itemCost,
      shopifyProductId: productId,
    });
  }

  // Upsert the order
  const order = await prisma.order.upsert({
    where: { workspaceId_shopifyId: { workspaceId, shopifyId } },
    create: {
      workspaceId,
      shopifyId,
      orderNumber,
      totalPrice: parseFloat(payload.total_price as string),
      subtotalPrice: parseFloat(payload.subtotal_price as string),
      totalCost: totalCost > 0 ? totalCost : null,
      currency: (payload.currency as string) || 'USD',
      financialStatus: (payload.financial_status as string) || 'pending',
      referringSource: referringSite || null,
      utmSource,
      utmMedium,
      utmCampaign,
      utmContent,
      utmTerm,
      fbclid,
      customerEmail,
      customerId,
      isNewCustomer,
      orderDate: new Date(payload.created_at as string),
      syncedAt: new Date(),
    },
    update: {
      totalPrice: parseFloat(payload.total_price as string),
      subtotalPrice: parseFloat(payload.subtotal_price as string),
      totalCost: totalCost > 0 ? totalCost : null,
      financialStatus: (payload.financial_status as string) || 'pending',
      utmSource: utmSource || undefined,
      utmMedium: utmMedium || undefined,
      utmCampaign: utmCampaign || undefined,
      utmContent: utmContent || undefined,
      fbclid: fbclid || undefined,
      isNewCustomer,
      syncedAt: new Date(),
    },
  });

  // Create order items
  // Delete existing items first (for updates)
  await prisma.orderItem.deleteMany({ where: { orderId: order.id } });

  for (const item of orderItems) {
    // Resolve internal product ID
    let productId: string | null = null;
    if (item.shopifyProductId) {
      const product = await prisma.product.findFirst({
        where: { workspaceId, shopifyId: item.shopifyProductId },
        select: { id: true },
      });
      productId = product?.id ?? null;
    }

    await prisma.orderItem.create({
      data: {
        orderId: order.id,
        productId,
        title: item.title,
        quantity: item.quantity,
        price: item.price,
        cost: item.cost,
      },
    });
  }

  // Attribution matching: try to match fbclid to a Meta ad
  if (fbclid) {
    // Find the ad variant that this click came from
    const existingAttribution = await prisma.attributionEvent.findFirst({
      where: { fbclid, workspaceId },
    });

    if (!existingAttribution) {
      const revenue = parseFloat(payload.total_price as string);
      const margin = totalCost > 0 ? revenue - totalCost : null;

      await prisma.attributionEvent.create({
        data: {
          workspaceId,
          orderId: order.id,
          fbclid,
          model: 'LAST_CLICK',
          touchType: 'CLICK',
          revenue,
          cost: totalCost > 0 ? totalCost : null,
          margin,
          conversionTime: new Date(payload.created_at as string),
        },
      });
    }
  }
}
