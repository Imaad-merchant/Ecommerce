import { PrismaClient } from '@adpilot/db';
import { ShopifyClient } from './client';

interface ProductsQueryResult {
  products: {
    edges: {
      node: {
        id: string;
        title: string;
        descriptionHtml: string;
        handle: string;
        status: string;
        productType: string;
        vendor: string;
        tags: string[];
        images: { edges: { node: { url: string } }[] };
        variants: {
          edges: {
            node: {
              price: string;
              compareAtPrice: string | null;
              inventoryQuantity: number;
            };
          }[];
        };
      };
      cursor: string;
    }[];
    pageInfo: { hasNextPage: boolean };
  };
}

const PRODUCTS_QUERY = `
  query GetProducts($first: Int!, $after: String) {
    products(first: $first, after: $after) {
      edges {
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
            edges { node { url } }
          }
          variants(first: 1) {
            edges {
              node {
                price
                compareAtPrice
                inventoryQuantity
              }
            }
          }
        }
        cursor
      }
      pageInfo { hasNextPage }
    }
  }
`;

export class ShopifyProductSync {
  constructor(
    private prisma: PrismaClient,
    private client: ShopifyClient,
  ) {}

  async syncAll(storeId: string): Promise<{ synced: number; errors: number }> {
    let synced = 0;
    let errors = 0;
    let cursor: string | null = null;
    let hasNextPage = true;

    while (hasNextPage) {
      const data = await this.client.graphql<ProductsQueryResult>({
        query: PRODUCTS_QUERY,
        variables: { first: 50, after: cursor },
      });

      const edges = data.products.edges;
      hasNextPage = data.products.pageInfo.hasNextPage;

      for (const { node, cursor: edgeCursor } of edges) {
        cursor = edgeCursor;
        try {
          const shopifyId = node.id.replace('gid://shopify/Product/', '');
          const variant = node.variants.edges[0]?.node;
          const images = node.images.edges.map(e => e.node.url);
          const totalInventory = node.variants.edges.reduce(
            (sum, v) => sum + (v.node.inventoryQuantity || 0),
            0
          );

          await this.prisma.product.upsert({
            where: {
              storeId_shopifyProductId: { storeId, shopifyProductId: shopifyId },
            },
            create: {
              shopifyProductId: shopifyId,
              storeId,
              title: node.title,
              description: node.descriptionHtml,
              handle: node.handle,
              imageUrls: images,
              price: parseFloat(variant?.price || '0'),
              compareAtPrice: variant?.compareAtPrice ? parseFloat(variant.compareAtPrice) : null,
              status: node.status.toLowerCase(),
              productType: node.productType || null,
              vendor: node.vendor || null,
              tags: node.tags,
              inventoryCount: totalInventory,
              syncedAt: new Date(),
            },
            update: {
              title: node.title,
              description: node.descriptionHtml,
              handle: node.handle,
              imageUrls: images,
              price: parseFloat(variant?.price || '0'),
              compareAtPrice: variant?.compareAtPrice ? parseFloat(variant.compareAtPrice) : null,
              status: node.status.toLowerCase(),
              productType: node.productType || null,
              vendor: node.vendor || null,
              tags: node.tags,
              inventoryCount: totalInventory,
              syncedAt: new Date(),
            },
          });

          synced++;
        } catch (err) {
          errors++;
          console.error(`Failed to sync product ${node.id}:`, err);
        }
      }
    }

    return { synced, errors };
  }
}
