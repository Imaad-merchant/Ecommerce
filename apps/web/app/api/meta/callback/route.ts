import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@adpilot/db';
import { requireAuth } from '@/lib/api-client';

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth();
    const searchParams = req.nextUrl.searchParams;
    const code = searchParams.get('code');

    if (!code) {
      return NextResponse.redirect(new URL('/settings/integrations?error=missing_code', req.url));
    }

    // Exchange code for access token
    const tokenUrl = new URL('https://graph.facebook.com/v19.0/oauth/access_token');
    tokenUrl.searchParams.set('client_id', process.env.META_APP_ID || '');
    tokenUrl.searchParams.set('client_secret', process.env.META_APP_SECRET || '');
    tokenUrl.searchParams.set('redirect_uri', `${process.env.NEXTAUTH_URL}/api/meta/callback`);
    tokenUrl.searchParams.set('code', code);

    const tokenResponse = await fetch(tokenUrl.toString());
    const tokenData = await tokenResponse.json();

    if (!tokenData.access_token) {
      return NextResponse.redirect(new URL('/settings/integrations?error=token_exchange', req.url));
    }

    // Get long-lived token
    const longLivedUrl = new URL('https://graph.facebook.com/v19.0/oauth/access_token');
    longLivedUrl.searchParams.set('grant_type', 'fb_exchange_token');
    longLivedUrl.searchParams.set('client_id', process.env.META_APP_ID || '');
    longLivedUrl.searchParams.set('client_secret', process.env.META_APP_SECRET || '');
    longLivedUrl.searchParams.set('fb_exchange_token', tokenData.access_token);

    const longLivedResponse = await fetch(longLivedUrl.toString());
    const longLivedData = await longLivedResponse.json();

    const accessToken = longLivedData.access_token || tokenData.access_token;
    const expiresIn = longLivedData.expires_in || 3600;

    // Get ad accounts
    const adAccountsResponse = await fetch(
      `https://graph.facebook.com/v19.0/me/adaccounts?fields=id,name,currency&access_token=${accessToken}`
    );
    const adAccountsData = await adAccountsResponse.json();
    const adAccount = adAccountsData.data?.[0];

    // Get pages
    const pagesResponse = await fetch(
      `https://graph.facebook.com/v19.0/me/accounts?access_token=${accessToken}`
    );
    const pagesData = await pagesResponse.json();
    const page = pagesData.data?.[0];

    await prisma.store.update({
      where: { id: user.storeId },
      data: {
        metaAccessToken: accessToken,
        metaAdAccountId: adAccount?.id || null,
        metaPageId: page?.id || null,
        metaTokenExpiresAt: new Date(Date.now() + expiresIn * 1000),
      },
    });

    await prisma.activityLog.create({
      data: {
        storeId: user.storeId,
        actor: `user:${user.id}`,
        action: 'META_CONNECTED',
        severity: 'INFO',
        details: { adAccountId: adAccount?.id, pageId: page?.id },
      },
    });

    return NextResponse.redirect(new URL('/settings/integrations?success=meta', req.url));
  } catch {
    return NextResponse.redirect(new URL('/settings/integrations?error=auth', req.url));
  }
}
