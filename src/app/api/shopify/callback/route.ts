import { NextRequest, NextResponse } from 'next/server';
import { createHmac } from 'crypto';
import { prisma } from '@/lib/db';
import { redis } from '@/lib/redis';
import { encrypt } from '@/lib/encryption';
import { apiError } from '@/lib/api';

// ── GET /api/shopify/callback ──────────────────────────────────
// Handle Shopify OAuth callback: verify, exchange code, encrypt token, store
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = req.nextUrl;
    const code = searchParams.get('code');
    const shop = searchParams.get('shop');
    const state = searchParams.get('state');
    const hmac = searchParams.get('hmac');

    if (!code || !shop || !state || !hmac) {
      return apiError('Missing required OAuth parameters', 400);
    }

    // Verify HMAC
    const secret = process.env.SHOPIFY_API_SECRET;
    if (!secret) {
      return apiError('Shopify API secret not configured', 500);
    }

    // Build the message for HMAC verification (all params except hmac)
    const params = new URLSearchParams(searchParams);
    params.delete('hmac');
    params.sort();
    const message = params.toString();

    const computedHmac = createHmac('sha256', secret)
      .update(message)
      .digest('hex');

    if (computedHmac !== hmac) {
      return apiError('Invalid HMAC signature', 401);
    }

    // Verify nonce and get workspace context
    const nonceData = await redis.get(`shopify:oauth:${state}`);
    if (!nonceData) {
      return apiError('Invalid or expired OAuth state', 401);
    }

    const { workspaceId } = JSON.parse(nonceData) as {
      workspaceId: string;
      userId: string;
      shop: string;
    };

    // Clean up nonce
    await redis.del(`shopify:oauth:${state}`);

    // Exchange code for permanent access token
    const tokenResponse = await fetch(`https://${shop}/admin/oauth/access_token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: process.env.SHOPIFY_API_KEY,
        client_secret: secret,
        code,
      }),
    });

    if (!tokenResponse.ok) {
      const error = await tokenResponse.text();
      console.error('[Shopify callback] Token exchange failed:', error);
      return apiError('Failed to exchange authorization code', 502);
    }

    const tokenData = (await tokenResponse.json()) as {
      access_token: string;
      scope: string;
    };

    // Encrypt the access token with AES-256-GCM
    const encryptedToken = encrypt(tokenData.access_token);

    // Store in workspace
    await prisma.workspace.update({
      where: { id: workspaceId },
      data: {
        shopifyDomain: shop,
        shopifyToken: encryptedToken,
        shopifyScopes: tokenData.scope,
      },
    });

    await prisma.activityLog.create({
      data: {
        workspaceId,
        actor: 'system',
        action: 'shopify.connected',
        details: { shop, scopes: tokenData.scope },
      },
    });

    // Redirect back to dashboard
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3001';
    return NextResponse.redirect(
      `${appUrl}/settings/integrations?shopify=connected`
    );
  } catch (err) {
    console.error('[GET /api/shopify/callback]', err);
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3001';
    return NextResponse.redirect(
      `${appUrl}/settings/integrations?shopify=error`
    );
  }
}
