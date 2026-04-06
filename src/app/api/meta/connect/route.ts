import { NextRequest } from 'next/server';
import { randomBytes } from 'crypto';
import { redis } from '@/lib/redis';
import { requireWorkspace, apiSuccess, apiError } from '@/lib/api';

const META_PERMISSIONS = [
  'ads_management',
  'ads_read',
  'business_management',
  'pages_read_engagement',
  'pages_manage_ads',
  'catalog_management',
].join(',');

// ── POST /api/meta/connect ─────────────────────────────────────
// Initiate Meta/Facebook OAuth flow
export async function POST(_req: NextRequest) {
  try {
    const session = await requireWorkspace();

    const appId = process.env.META_APP_ID;
    const redirectUri = `${process.env.NEXT_PUBLIC_APP_URL}/api/meta/callback`;

    if (!appId) {
      return apiError('Meta App ID not configured', 500);
    }

    // Generate state for CSRF protection
    const state = randomBytes(16).toString('hex');

    await redis.set(
      `meta:oauth:${state}`,
      JSON.stringify({
        workspaceId: session.user.workspaceId,
        userId: session.user.id,
      }),
      'EX',
      600
    );

    const authUrl =
      `https://www.facebook.com/v19.0/dialog/oauth?` +
      `client_id=${appId}` +
      `&redirect_uri=${encodeURIComponent(redirectUri)}` +
      `&state=${state}` +
      `&scope=${META_PERMISSIONS}` +
      `&response_type=code`;

    return apiSuccess({ authUrl });
  } catch (err) {
    if (err instanceof Response || (err && typeof err === 'object' && 'status' in err)) return err as Response;
    console.error('[POST /api/meta/connect]', err);
    return apiError('Failed to initiate Meta connection', 500);
  }
}
