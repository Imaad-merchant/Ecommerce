import { PrismaClient } from '@adpilot/db';
import { ShopifyClient } from './client';

interface OrdersQueryResult {
  orders: {
    edges: {
      node: {
        id: string;
        name: string;
        totalPriceSet: { shopMoney: { amount: string; currencyCode: string } };
        subtotalPriceSet: { shopMoney: { amount: string } };
        displayFinancialStatus: string;
        referringSite: string | null;
        landingPage: string | null;
        customer: { email: string } | null;
        lineItems: {
          edges: {
            node: {
              product: { id: string } | null;
              title: string;
              quantity: number;
              originalUnitPriceSet: { shopMoney: { amount: string } };
            };
          }[];
        };
        createdAt: string;
      };
      cursor: string;
    }[];
    pageInfo: { hasNextPage: boolean };
  };
}

const ORDERS_QUERY = `
  query GetOrders($first: Int!, $after: String, $query: String) {
    orders(first: $first, after: $after, query: $query, sortKey: CREATED_AT, reverse: true) {
      edges {
        node {
          id
          name
          totalPriceSet { shopMoney { amount currencyCode } }
          subtotalPriceSet { shopMoney { amount } }
          displayFinancialStatus
          referringSite
          landingPage
          customer { email }
          lineItems(first: 50) {
            edges {
              node {
                product { id }
                title
                quantity
                originalUnitPriceSet { shopMoney { amount } }
              }
            }
          }
          createdAt
        }
        cursor
      }
      pageInfo { hasNextPage }
    }
  }
`;

export class ShopifyOrderSync {
  constructor(
    private prisma: PrismaClient,
    private client: ShopifyClient,
  ) {}

  async syncSince(storeId: string, since: Date): Promise<{ synced: number; errors: number }> {
    let synced = 0;
    let errors = 0;
    let cursor: string | null = null;
    let hasNextPage = true;
    const sinceStr = since.toISOString();

    while (hasNextPage) {
      const data = await this.client.graphql<OrdersQueryResult>({
        query: ORDERS_QUERY,
        variables: {
          first: 50,
          after: cursor,
          query: `created_at:>='${sinceStr}'`,
        },
      });

      const edges = data.orders.edges;
      hasNextPage = data.orders.pageInfo.hasNextPage;

      for (const { node, cursor: edgeCursor } of edges) {
        cursor = edgeCursor;
        try {
          const shopifyId = node.id.replace('gid://shopify/Order/', '');
          const utmParams = this.extractUtmParams(node.landingPage);

          const order = await this.prisma.order.upsert({
            where: {
              storeId_shopifyOrderId: { storeId, shopifyOrderId: shopifyId },
            },
            create: {
              shopifyOrderId: shopifyId,
              storeId,
              totalPrice: parseFloat(node.totalPriceSet.shopMoney.amount),
              subtotalPrice: parseFloat(node.subtotalPriceSet.shopMoney.amount),
              currency: node.totalPriceSet.shopMoney.currencyCode,
              financialStatus: node.displayFinancialStatus,
              referringSource: node.referringSite,
              utmSource: utmParams.source,
              utmMedium: utmParams.medium,
              utmCampaign: utmParams.campaign,
              utmContent: utmParams.content,
              customerEmail: node.customer?.email,
              orderDate: new Date(node.createdAt),
              syncedAt: new Date(),
            },
            update: {
              totalPrice: parseFloat(node.totalPriceSet.shopMoney.amount),
              financialStatus: node.displayFinancialStatus,
              syncedAt: new Date(),
            },
          });

          // Upsert line items
          for (const { node: item } of node.lineItems.edges) {
            const productShopifyId = item.product?.id?.replace('gid://shopify/Product/', '') ?? null;
            let productId: string | null = null;

            if (productShopifyId) {
              const product = await this.prisma.product.findUnique({
                where: { storeId_shopifyProductId: { storeId, shopifyProductId: productShopifyId } },
                select: { id: true },
              });
              productId = product?.id ?? null;
            }

            await this.prisma.orderItem.create({
              data: {
                orderId: order.id,
                productId,
                title: item.title,
                quantity: item.quantity,
                price: parseFloat(item.originalUnitPriceSet.shopMoney.amount),
              },
            });
          }

          synced++;
        } catch (err) {
          errors++;
          console.error(`Failed to sync order ${node.id}:`, err);
        }
      }
    }

    return { synced, errors };
  }

  private extractUtmParams(landingPage: string | null): {
    source?: string;
    medium?: string;
    campaign?: string;
    content?: string;
  } {
    if (!landingPage) return {};
    try {
      const url = new URL(landingPage, 'https://placeholder.com');
      return {
        source: url.searchParams.get('utm_source') ?? undefined,
        medium: url.searchParams.get('utm_medium') ?? undefined,
        campaign: url.searchParams.get('utm_campaign') ?? undefined,
        content: url.searchParams.get('utm_content') ?? undefined,
      };
    } catch {
      return {};
    }
  }
}
