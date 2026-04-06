import { NextRequest } from 'next/server';
import { z } from 'zod';
import { randomBytes } from 'crypto';
import { redis } from '@/lib/redis';
import { requireWorkspace, apiSuccess, apiError } from '@/lib/api';

const ConnectSchema = z.object({
  shop: z.string().min(1).regex(/^[a-zA-Z0-9-]+\.myshopify\.com$/),
});

const SHOPIFY_SCOPES = [
  'read_products',
  'read_orders',
  'read_customers',
  'read_analytics',
  'write_products',
].join(',');

// ── POST /api/shopify/connect ──────────────────────────────────
// Initiate Shopify OAuth flow
export async function POST(req: NextRequest) {
  try {
    const session = await requireWorkspace();
    const body = await req.json();
    const parsed = ConnectSchema.safeParse(body);

    if (!parsed.success) {
      return apiError('Validation failed', 400, { issues: parsed.error.issues });
    }

    const { shop } = parsed.data;
    const clientId = process.env.SHOPIFY_API_KEY;
    const redirectUri = `${process.env.NEXT_PUBLIC_APP_URL}/api/shopify/callback`;

    if (!clientId) {
      return apiError('Shopify API key not configured', 500);
    }

    // Generate nonce for CSRF protection
    const nonce = randomBytes(16).toString('hex');

    // Store nonce in Redis with workspace context (expires in 10 min)
    await redis.set(
      `shopify:oauth:${nonce}`,
      JSON.stringify({
        workspaceId: session.user.workspaceId,
        userId: session.user.id,
        shop,
      }),
      'EX',
      600
    );

    const authUrl =
      `https://${shop}/admin/oauth/authorize?` +
      `client_id=${clientId}` +
      `&scope=${SHOPIFY_SCOPES}` +
      `&redirect_uri=${encodeURIComponent(redirectUri)}` +
      `&state=${nonce}`;

    return apiSuccess({ authUrl });
  } catch (err) {
    if (err instanceof Response || (err && typeof err === 'object' && 'status' in err)) return err as Response;
    console.error('[POST /api/shopify/connect]', err);
    return apiError('Failed to initiate Shopify connection', 500);
  }
}
