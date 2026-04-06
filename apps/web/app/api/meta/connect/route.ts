import { NextRequest, NextResponse } from 'next/server';
import { requireAuth, apiError } from '@/lib/api-client';

export async function POST(req: NextRequest) {
  try {
    await requireAuth();

    const appId = process.env.META_APP_ID;
    const redirectUri = `${process.env.NEXTAUTH_URL}/api/meta/callback`;
    const scopes = 'ads_management,ads_read,business_management,pages_read_engagement';

    const state = crypto.randomUUID();
    const authUrl = `https://www.facebook.com/v19.0/dialog/oauth?client_id=${appId}&redirect_uri=${encodeURIComponent(redirectUri)}&scope=${scopes}&state=${state}&response_type=code`;

    return NextResponse.json({ authUrl, state });
  } catch {
    return apiError('Unauthorized', 401);
  }
}
