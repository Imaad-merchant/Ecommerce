import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { redis } from '@/lib/redis';
import { encrypt } from '@/lib/encryption';
import { apiError } from '@/lib/api';

// ── GET /api/meta/callback ─────────────────────────────────────
// Handle Meta OAuth callback: exchange code, get long-lived token, fetch ad accounts + pages
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = req.nextUrl;
    const code = searchParams.get('code');
    const state = searchParams.get('state');
    const errorParam = searchParams.get('error');

    const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3001';

    if (errorParam) {
      const errorReason = searchParams.get('error_reason') || 'unknown';
      console.error('[Meta callback] OAuth error:', errorParam, errorReason);
      return NextResponse.redirect(`${appUrl}/settings/integrations?meta=error&reason=${errorReason}`);
    }

    if (!code || !state) {
      return apiError('Missing required OAuth parameters', 400);
    }

    // Verify state
    const stateData = await redis.get(`meta:oauth:${state}`);
    if (!stateData) {
      return apiError('Invalid or expired OAuth state', 401);
    }

    const { workspaceId } = JSON.parse(stateData) as {
      workspaceId: string;
      userId: string;
    };
    await redis.del(`meta:oauth:${state}`);

    const appId = process.env.META_APP_ID;
    const appSecret = process.env.META_APP_SECRET;
    const redirectUri = `${process.env.NEXT_PUBLIC_APP_URL}/api/meta/callback`;

    if (!appId || !appSecret) {
      return apiError('Meta app credentials not configured', 500);
    }

    // Step 1: Exchange code for short-lived token
    const tokenUrl =
      `https://graph.facebook.com/v19.0/oauth/access_token?` +
      `client_id=${appId}` +
      `&redirect_uri=${encodeURIComponent(redirectUri)}` +
      `&client_secret=${appSecret}` +
      `&code=${code}`;

    const tokenRes = await fetch(tokenUrl);
    if (!tokenRes.ok) {
      console.error('[Meta callback] Token exchange failed:', await tokenRes.text());
      return NextResponse.redirect(`${appUrl}/settings/integrations?meta=error`);
    }

    const tokenData = (await tokenRes.json()) as { access_token: string; token_type: string };

    // Step 2: Exchange for long-lived token (60 days)
    const longLivedUrl =
      `https://graph.facebook.com/v19.0/oauth/access_token?` +
      `grant_type=fb_exchange_token` +
      `&client_id=${appId}` +
      `&client_secret=${appSecret}` +
      `&fb_exchange_token=${tokenData.access_token}`;

    const longLivedRes = await fetch(longLivedUrl);
    if (!longLivedRes.ok) {
      console.error('[Meta callback] Long-lived token exchange failed:', await longLivedRes.text());
      return NextResponse.redirect(`${appUrl}/settings/integrations?meta=error`);
    }

    const longLivedData = (await longLivedRes.json()) as {
      access_token: string;
      token_type: string;
      expires_in: number;
    };

    const encryptedToken = encrypt(longLivedData.access_token);
    const tokenExpiry = new Date(Date.now() + longLivedData.expires_in * 1000);

    // Step 3: Fetch ad accounts
    const adAccountsRes = await fetch(
      `https://graph.facebook.com/v19.0/me/adaccounts?fields=id,name,account_status,currency,timezone_name&access_token=${longLivedData.access_token}`
    );
    const adAccountsData = (await adAccountsRes.json()) as {
      data: Array<{ id: string; name: string; account_status: number; currency: string }>;
    };

    // Step 4: Fetch pages
    const pagesRes = await fetch(
      `https://graph.facebook.com/v19.0/me/accounts?fields=id,name,category&access_token=${longLivedData.access_token}`
    );
    const pagesData = (await pagesRes.json()) as {
      data: Array<{ id: string; name: string; category: string }>;
    };

    // Use first active ad account and first page as defaults
    const activeAdAccount = adAccountsData.data?.find((a) => a.account_status === 1);
    const firstPage = pagesData.data?.[0];

    // Step 5: Fetch pixel for the ad account
    let pixelId: string | null = null;
    if (activeAdAccount) {
      try {
        const pixelRes = await fetch(
          `https://graph.facebook.com/v19.0/${activeAdAccount.id}/adspixels?fields=id,name&access_token=${longLivedData.access_token}`
        );
        const pixelData = (await pixelRes.json()) as {
          data: Array<{ id: string; name: string }>;
        };
        pixelId = pixelData.data?.[0]?.id ?? null;
      } catch {
        // Pixel fetch is non-critical
      }
    }

    // Store in workspace
    await prisma.workspace.update({
      where: { id: workspaceId },
      data: {
        metaAccessToken: encryptedToken,
        metaTokenExpiry: tokenExpiry,
        metaAdAccountId: activeAdAccount?.id ?? null,
        metaPageId: firstPage?.id ?? null,
        metaPixelId: pixelId,
      },
    });

    await prisma.activityLog.create({
      data: {
        workspaceId,
        actor: 'system',
        action: 'meta.connected',
        details: {
          adAccounts: adAccountsData.data?.length ?? 0,
          pages: pagesData.data?.length ?? 0,
          pixelId,
        },
      },
    });

    return NextResponse.redirect(`${appUrl}/settings/integrations?meta=connected`);
  } catch (err) {
    console.error('[GET /api/meta/callback]', err);
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3001';
    return NextResponse.redirect(`${appUrl}/settings/integrations?meta=error`);
  }
}
