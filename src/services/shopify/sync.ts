/**
 * Shopify Sync Service - Products & Orders with UTM extraction
 */

import { prisma } from '@/lib/db';
import { decrypt } from '@/lib/encryption';
import { ShopifyClient } from './client';

// ── GraphQL Queries ─────────────────────────────────────────

const PRODUCTS_QUERY = `
  query FetchProducts($cursor: String) {
    products(first: 50, after: $cursor) {
      edges {
        cursor
        node {
          id
          title
          descriptionHtml
          handle
          status
          productType
          vendor
          tags
          images(first: 10) {
            edges {
              node {
                url
              }
            }
          }
          variants(first: 10) {
            edges {
              node {
                id
                price
                compareAtPrice
                inventoryQuantity
                inventoryItem {
                  unitCost {
                    amount
                  }
                }
              }
            }
          }
        }
      }
      pageInfo {
        hasNextPage
        endCursor
      }
    }
  }
`;

const ORDERS_QUERY = `
  query FetchOrders($cursor: String, $since: String) {
    orders(first: 50, after: $cursor, query: $since, sortKey: CREATED_AT) {
      edges {
        cursor
        node {
          id
          name
          createdAt
          totalPriceSet {
            shopMoney {
              amount
              currencyCode
            }
          }
          subtotalPriceSet {
            shopMoney {
              amount
            }
          }
          displayFinancialStatus
          customer {
            id
            email
            ordersCount
          }
          lineItems(first: 50) {
            edges {
              node {
                title
                quantity
                originalUnitPriceSet {
                  shopMoney {
                    amount
                  }
                }
                product {
                  id
                }
                variant {
                  inventoryItem {
                    unitCost {
                      amount
                    }
                  }
                }
              }
            }
          }
          customerJourneySummary {
            firstVisit {
              landingPage
              referrerUrl
              source
              sourceType
              utmParameters {
                source
                medium
                campaign
                content
                term
              }
            }
            lastVisit {
              landingPage
              referrerUrl
              source
              sourceType
              utmParameters {
                source
                medium
                campaign
                content
                term
              }
            }
          }
        }
      }
      pageInfo {
        hasNextPage
        endCursor
      }
    }
  }
`;

// ── Types ───────────────────────────────────────────────────

interface ShopifyProductNode {
  id: string;
  title: string;
  descriptionHtml: string | null;
  handle: string;
  status: string;
  productType: string | null;
  vendor: string | null;
  tags: string[];
  images: {
    edges: Array<{ node: { url: string } }>;
  };
  variants: {
    edges: Array<{
      node: {
        id: string;
        price: string;
        compareAtPrice: string | null;
        inventoryQuantity: number | null;
        inventoryItem: {
          unitCost: { amount: string } | null;
        } | null;
      };
    }>;
  };
}

interface ShopifyOrderNode {
  id: string;
  name: string;
  createdAt: string;
  totalPriceSet: { shopMoney: { amount: string; currencyCode: string } };
  subtotalPriceSet: { shopMoney: { amount: string } };
  displayFinancialStatus: string;
  customer: {
    id: string;
    email: string;
    ordersCount: number;
  } | null;
  lineItems: {
    edges: Array<{
      node: {
        title: string;
        quantity: number;
        originalUnitPriceSet: { shopMoney: { amount: string } };
        product: { id: string } | null;
        variant: { inventoryItem: { unitCost: { amount: string } | null } | null } | null;
      };
    }>;
  };
  customerJourneySummary: {
    firstVisit: VisitData | null;
    lastVisit: VisitData | null;
  } | null;
}

interface VisitData {
  landingPage: string | null;
  referrerUrl: string | null;
  source: string | null;
  sourceType: string | null;
  utmParameters: {
    source: string | null;
    medium: string | null;
    campaign: string | null;
    content: string | null;
    term: string | null;
  } | null;
}

interface ProductsData {
  products: {
    edges: Array<{ node: ShopifyProductNode; cursor: string }>;
    pageInfo: { hasNextPage: boolean; endCursor: string | null };
  };
}

interface OrdersData {
  orders: {
    edges: Array<{ node: ShopifyOrderNode; cursor: string }>;
    pageInfo: { hasNextPage: boolean; endCursor: string | null };
  };
}

// ── Helpers ─────────────────────────────────────────────────

function extractShopifyNumericId(gid: string): string {
  // "gid://shopify/Product/123456" -> "123456"
  const parts = gid.split('/');
  return parts[parts.length - 1];
}

function extractFbclidFromUrl(url: string | null): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.searchParams.get('fbclid');
  } catch {
    // Try regex fallback for partial URLs
    const match = url.match(/[?&]fbclid=([^&]+)/);
    return match ? match[1] : null;
  }
}

function extractUtmFromUrl(url: string | null): Record<string, string | null> {
  const result: Record<string, string | null> = {
    utmSource: null,
    utmMedium: null,
    utmCampaign: null,
    utmContent: null,
    utmTerm: null,
  };

  if (!url) return result;

  try {
    const parsed = new URL(url);
    result.utmSource = parsed.searchParams.get('utm_source');
    result.utmMedium = parsed.searchParams.get('utm_medium');
    result.utmCampaign = parsed.searchParams.get('utm_campaign');
    result.utmContent = parsed.searchParams.get('utm_content');
    result.utmTerm = parsed.searchParams.get('utm_term');
  } catch {
    // silently ignore invalid URLs
  }

  return result;
}

async function getShopifyClient(workspaceId: string): Promise<ShopifyClient> {
  const workspace = await prisma.workspace.findUniqueOrThrow({
    where: { id: workspaceId },
    select: { shopifyDomain: true, shopifyToken: true },
  });

  if (!workspace.shopifyDomain || !workspace.shopifyToken) {
    throw new Error(`Workspace ${workspaceId} has no Shopify connection configured`);
  }

  const accessToken = decrypt(workspace.shopifyToken);
  return new ShopifyClient(workspace.shopifyDomain, accessToken);
}

// ── Product Sync ────────────────────────────────────────────

export async function syncProducts(workspaceId: string): Promise<{
  created: number;
  updated: number;
  total: number;
}> {
  const client = await getShopifyClient(workspaceId);
  const now = new Date();

  let created = 0;
  let updated = 0;

  const allProducts = await client.graphqlPaginated<ShopifyProductNode, ProductsData>(
    PRODUCTS_QUERY,
    {},
    (data) => data.products
  );

  // Process in batches of 10 to avoid DB overload
  const batchSize = 10;
  for (let i = 0; i < allProducts.length; i += batchSize) {
    const batch = allProducts.slice(i, i + batchSize);

    await prisma.$transaction(
      batch.map((product) => {
        const shopifyId = extractShopifyNumericId(product.id);
        const firstVariant = product.variants.edges[0]?.node;
        const imageUrls = product.images.edges.map((e) => e.node.url);

        const price = firstVariant?.price ?? '0';
        const compareAtPrice = firstVariant?.compareAtPrice ?? null;
        const costPerItem = firstVariant?.inventoryItem?.unitCost?.amount ?? null;
        const inventoryCount = product.variants.edges.reduce(
          (sum, e) => sum + (e.node.inventoryQuantity ?? 0),
          0
        );

        return prisma.product.upsert({
          where: {
            workspaceId_shopifyId: {
              workspaceId,
              shopifyId,
            },
          },
          create: {
            workspaceId,
            shopifyId,
            title: product.title,
            description: product.descriptionHtml,
            handle: product.handle,
            imageUrls,
            price,
            compareAtPrice,
            costPerItem,
            status: product.status.toLowerCase(),
            productType: product.productType,
            vendor: product.vendor,
            tags: product.tags,
            inventoryCount,
            syncedAt: now,
          },
          update: {
            title: product.title,
            description: product.descriptionHtml,
            handle: product.handle,
            imageUrls,
            price,
            compareAtPrice,
            costPerItem,
            status: product.status.toLowerCase(),
            productType: product.productType,
            vendor: product.vendor,
            tags: product.tags,
            inventoryCount,
            syncedAt: now,
          },
        });
      })
    );

    // Count created vs updated (approximate via existing check)
    const existingIds = await prisma.product.findMany({
      where: {
        workspaceId,
        shopifyId: { in: batch.map((p) => extractShopifyNumericId(p.id)) },
        createdAt: { lt: now },
      },
      select: { shopifyId: true },
    });
    const existingSet = new Set(existingIds.map((e) => e.shopifyId));

    for (const p of batch) {
      if (existingSet.has(extractShopifyNumericId(p.id))) {
        updated++;
      } else {
        created++;
      }
    }
  }

  return { created, updated, total: allProducts.length };
}

// ── Order Sync ──────────────────────────────────────────────

export async function syncOrders(
  workspaceId: string,
  since: Date
): Promise<{
  created: number;
  updated: number;
  total: number;
}> {
  const client = await getShopifyClient(workspaceId);
  const now = new Date();
  const sinceStr = `created_at:>='${since.toISOString()}'`;

  let created = 0;
  let updated = 0;

  const allOrders = await client.graphqlPaginated<ShopifyOrderNode, OrdersData>(
    ORDERS_QUERY,
    { since: sinceStr },
    (data) => data.orders
  );

  // Process one order at a time due to complex nested creation
  for (const order of allOrders) {
    const shopifyId = extractShopifyNumericId(order.id);

    // Extract UTM and fbclid from customer journey
    const lastVisit = order.customerJourneySummary?.lastVisit;
    const firstVisit = order.customerJourneySummary?.firstVisit;
    const utmData = lastVisit?.utmParameters;
    const landingPage = lastVisit?.landingPage ?? firstVisit?.landingPage ?? null;

    // Extract fbclid from landing page URL
    const fbclid = extractFbclidFromUrl(landingPage);

    // Also extract UTMs from URL as fallback
    const urlUtms = extractUtmFromUrl(landingPage);

    const utmSource = utmData?.source ?? urlUtms.utmSource;
    const utmMedium = utmData?.medium ?? urlUtms.utmMedium;
    const utmCampaign = utmData?.campaign ?? urlUtms.utmCampaign;
    const utmContent = utmData?.content ?? urlUtms.utmContent;
    const utmTerm = utmData?.term ?? urlUtms.utmTerm;

    const referringSource =
      lastVisit?.source ?? firstVisit?.source ?? null;

    const isNewCustomer = order.customer
      ? order.customer.ordersCount <= 1
      : true;

    // Calculate total COGS
    let totalCost = 0;
    const lineItems = order.lineItems.edges.map((e) => {
      const unitCost = e.node.variant?.inventoryItem?.unitCost?.amount;
      const cost = unitCost ? parseFloat(unitCost) * e.node.quantity : null;
      if (cost !== null) totalCost += cost;
      return {
        ...e.node,
        calculatedCost: cost,
      };
    });

    const existing = await prisma.order.findUnique({
      where: {
        workspaceId_shopifyId: { workspaceId, shopifyId },
      },
      select: { id: true },
    });

    if (existing) {
      // Update existing order
      await prisma.order.update({
        where: { id: existing.id },
        data: {
          totalPrice: order.totalPriceSet.shopMoney.amount,
          subtotalPrice: order.subtotalPriceSet.shopMoney.amount,
          totalCost: totalCost > 0 ? totalCost : null,
          currency: order.totalPriceSet.shopMoney.currencyCode,
          financialStatus: order.displayFinancialStatus,
          referringSource,
          utmSource,
          utmMedium,
          utmCampaign,
          utmContent,
          utmTerm,
          fbclid,
          customerEmail: order.customer?.email ?? null,
          customerId: order.customer ? extractShopifyNumericId(order.customer.id) : null,
          isNewCustomer,
          syncedAt: now,
        },
      });
      updated++;
    } else {
      // Create new order with line items
      // First, resolve product IDs for line items
      const productShopifyIds = lineItems
        .map((li) => li.product?.id)
        .filter((id): id is string => id !== null)
        .map(extractShopifyNumericId);

      const products = await prisma.product.findMany({
        where: {
          workspaceId,
          shopifyId: { in: productShopifyIds },
        },
        select: { id: true, shopifyId: true },
      });
      const productMap = new Map(products.map((p) => [p.shopifyId, p.id]));

      await prisma.order.create({
        data: {
          workspaceId,
          shopifyId,
          orderNumber: order.name,
          totalPrice: order.totalPriceSet.shopMoney.amount,
          subtotalPrice: order.subtotalPriceSet.shopMoney.amount,
          totalCost: totalCost > 0 ? totalCost : null,
          currency: order.totalPriceSet.shopMoney.currencyCode,
          financialStatus: order.displayFinancialStatus,
          referringSource,
          utmSource,
          utmMedium,
          utmCampaign,
          utmContent,
          utmTerm,
          fbclid,
          customerEmail: order.customer?.email ?? null,
          customerId: order.customer ? extractShopifyNumericId(order.customer.id) : null,
          isNewCustomer,
          orderDate: new Date(order.createdAt),
          syncedAt: now,
          items: {
            create: lineItems.map((li) => {
              const productShopifyId = li.product
                ? extractShopifyNumericId(li.product.id)
                : null;
              const productId = productShopifyId
                ? productMap.get(productShopifyId) ?? null
                : null;

              return {
                productId,
                title: li.title,
                quantity: li.quantity,
                price: li.originalUnitPriceSet.shopMoney.amount,
                cost: li.calculatedCost
                  ? (li.calculatedCost / li.quantity).toFixed(2)
                  : null,
              };
            }),
          },
        },
      });
      created++;
    }
  }

  return { created, updated, total: allOrders.length };
}
