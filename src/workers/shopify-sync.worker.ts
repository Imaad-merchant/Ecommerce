import { Worker, Job } from 'bullmq';
import { PrismaClient } from '@prisma/client';
import { connection } from './queues';
import { decrypt } from '../lib/encryption';
import { ShopifyClient } from '../services/shopify/client';
import IORedis from 'ioredis';

const prisma = new PrismaClient();
const redis = new IORedis(process.env.REDIS_URL!);

export function createShopifySyncWorker() {
  const worker = new Worker(
    'shopify-sync',
    async (job: Job) => {
      console.log(`[shopify-sync] Starting sync cycle, job ${job.id}`);

      // Get all workspaces with Shopify connected
      const workspaces = await prisma.workspace.findMany({
        where: {
          shopifyDomain: { not: null },
          shopifyToken: { not: null },
        },
        select: {
          id: true,
          shopifyDomain: true,
          shopifyToken: true,
        },
      });

      console.log(`[shopify-sync] Syncing ${workspaces.length} workspaces`);

      let synced = 0;
      let errored = 0;

      for (const workspace of workspaces) {
        try {
          // Check kill switch
          const isKilled = await redis.get(`killswitch:${workspace.id}`);
          if (isKilled) {
            console.log(`[shopify-sync] Skipping ${workspace.id} (kill switch active)`);
            continue;
          }

          const token = decrypt(workspace.shopifyToken!);
          const client = new ShopifyClient(workspace.shopifyDomain!, token);

          await syncProducts(client, workspace.id);
          await syncOrders(client, workspace.id);

          await redis.set(`sync:shopify:${workspace.id}:lastRun`, new Date().toISOString());
          synced++;

          job.updateProgress(Math.round((synced / workspaces.length) * 100));
        } catch (err) {
          errored++;
          console.error(`[shopify-sync] Error for workspace ${workspace.id}:`, err);
        }
      }

      return { synced, errored, total: workspaces.length };
    },
    {
      connection,
      concurrency: 2,
      limiter: { max: 10, duration: 60000 }, // max 10 jobs per minute
    }
  );

  worker.on('failed', (job, err) => {
    console.error(`[shopify-sync] Job ${job?.id} failed:`, err.message);
  });

  return worker;
}

async function syncProducts(client: ShopifyClient, workspaceId: string) {
  interface ShopifyProduct {
    id: string;
    title: string;
    body_html: string;
    handle: string;
    images: Array<{ src: string }>;
    variants: Array<{ price: string; compare_at_price: string | null; inventory_quantity: number }>;
    status: string;
    product_type: string;
    vendor: string;
    tags: string;
  }

  const products = await client.restPaginated<ShopifyProduct>(
    'products.json?limit=250&fields=id,title,body_html,handle,images,variants,status,product_type,vendor,tags',
    'products'
  );

  for (const product of products) {
    const shopifyId = String(product.id);
    const firstVariant = product.variants?.[0];
    const imageUrls = (product.images || []).map((img) => img.src);
    const tags = product.tags ? product.tags.split(',').map((t) => t.trim()).filter(Boolean) : [];

    await prisma.product.upsert({
      where: { workspaceId_shopifyId: { workspaceId, shopifyId } },
      create: {
        workspaceId,
        shopifyId,
        title: product.title,
        description: product.body_html || null,
        handle: product.handle,
        imageUrls,
        price: parseFloat(firstVariant?.price || '0'),
        compareAtPrice: firstVariant?.compare_at_price ? parseFloat(firstVariant.compare_at_price) : null,
        status: product.status || 'active',
        productType: product.product_type || null,
        vendor: product.vendor || null,
        tags,
        inventoryCount: firstVariant?.inventory_quantity ?? null,
        syncedAt: new Date(),
      },
      update: {
        title: product.title,
        description: product.body_html || null,
        imageUrls,
        price: parseFloat(firstVariant?.price || '0'),
        compareAtPrice: firstVariant?.compare_at_price ? parseFloat(firstVariant.compare_at_price) : null,
        status: product.status || 'active',
        productType: product.product_type || null,
        vendor: product.vendor || null,
        tags,
        inventoryCount: firstVariant?.inventory_quantity ?? null,
        syncedAt: new Date(),
      },
    });
  }

  console.log(`[shopify-sync] Synced ${products.length} products for workspace ${workspaceId}`);
}

async function syncOrders(client: ShopifyClient, workspaceId: string) {
  // Fetch orders from the last 24 hours
  const sinceDate = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

  interface ShopifyOrder {
    id: string;
    order_number: string;
    total_price: string;
    subtotal_price: string;
    currency: string;
    financial_status: string;
    landing_site: string;
    referring_site: string;
    email: string;
    customer: { id: string; email: string } | null;
    created_at: string;
    line_items: Array<{
      product_id: string;
      title: string;
      quantity: number;
      price: string;
    }>;
    note_attributes: Array<{ name: string; value: string }>;
  }

  const orders = await client.restPaginated<ShopifyOrder>(
    `orders.json?limit=250&status=any&updated_at_min=${sinceDate}`,
    'orders'
  );

  for (const order of orders) {
    const shopifyId = String(order.id);

    // Extract UTM / fbclid from landing_site
    let utmSource: string | null = null;
    let utmMedium: string | null = null;
    let utmCampaign: string | null = null;
    let utmContent: string | null = null;
    let fbclid: string | null = null;

    try {
      const url = new URL(order.landing_site, 'https://placeholder.com');
      utmSource = url.searchParams.get('utm_source');
      utmMedium = url.searchParams.get('utm_medium');
      utmCampaign = url.searchParams.get('utm_campaign');
      utmContent = url.searchParams.get('utm_content');
      fbclid = url.searchParams.get('fbclid');
    } catch {
      // ignore
    }

    for (const attr of order.note_attributes || []) {
      if (attr.name === '_fbclid' || attr.name === 'fbclid') fbclid = attr.value;
    }

    const customerEmail = order.email || order.customer?.email || null;

    // Check new vs returning
    let isNewCustomer = true;
    if (customerEmail) {
      const prev = await prisma.order.count({
        where: { workspaceId, customerEmail, shopifyId: { not: shopifyId } },
      });
      isNewCustomer = prev === 0;
    }

    await prisma.order.upsert({
      where: { workspaceId_shopifyId: { workspaceId, shopifyId } },
      create: {
        workspaceId,
        shopifyId,
        orderNumber: String(order.order_number),
        totalPrice: parseFloat(order.total_price),
        subtotalPrice: parseFloat(order.subtotal_price),
        currency: order.currency || 'USD',
        financialStatus: order.financial_status,
        referringSource: order.referring_site || null,
        utmSource,
        utmMedium,
        utmCampaign,
        utmContent,
        fbclid,
        customerEmail,
        customerId: order.customer?.id ? String(order.customer.id) : null,
        isNewCustomer,
        orderDate: new Date(order.created_at),
        syncedAt: new Date(),
      },
      update: {
        totalPrice: parseFloat(order.total_price),
        subtotalPrice: parseFloat(order.subtotal_price),
        financialStatus: order.financial_status,
        syncedAt: new Date(),
      },
    });
  }

  console.log(`[shopify-sync] Synced ${orders.length} orders for workspace ${workspaceId}`);
}
