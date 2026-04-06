import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@adpilot/db';
import { requireAuth } from '@/lib/api-client';

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth();
    const searchParams = req.nextUrl.searchParams;
    const code = searchParams.get('code');
    const shop = searchParams.get('shop');

    if (!code || !shop) {
      return NextResponse.redirect(new URL('/settings/integrations?error=missing_params', req.url));
    }

    // Exchange code for access token
    const tokenResponse = await fetch(`https://${shop}/admin/oauth/access_token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: process.env.SHOPIFY_API_KEY,
        client_secret: process.env.SHOPIFY_API_SECRET,
        code,
      }),
    });

    const { access_token } = await tokenResponse.json();

    if (!access_token) {
      return NextResponse.redirect(new URL('/settings/integrations?error=token_exchange', req.url));
    }

    // Store the access token
    await prisma.store.update({
      where: { id: user.storeId },
      data: {
        shopifyDomain: shop,
        shopifyAccessToken: access_token,
      },
    });

    await prisma.activityLog.create({
      data: {
        storeId: user.storeId,
        actor: `user:${user.id}`,
        action: 'SHOPIFY_CONNECTED',
        severity: 'INFO',
        details: { shop },
      },
    });

    return NextResponse.redirect(new URL('/settings/integrations?success=shopify', req.url));
  } catch {
    return NextResponse.redirect(new URL('/settings/integrations?error=auth', req.url));
  }
}
