import { NextRequest, NextResponse } from 'next/server';
import { requireAuth, apiError } from '@/lib/api-client';

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth();
    const { shop } = await req.json();

    if (!shop) return apiError('Shop domain required');

    const apiKey = process.env.SHOPIFY_API_KEY;
    const scopes = process.env.SHOPIFY_SCOPES || 'read_products,read_orders,read_analytics';
    const redirectUri = `${process.env.NEXTAUTH_URL}/api/shopify/callback`;

    const nonce = crypto.randomUUID();
    const authUrl = `https://${shop}/admin/oauth/authorize?client_id=${apiKey}&scope=${scopes}&redirect_uri=${encodeURIComponent(redirectUri)}&state=${nonce}`;

    return NextResponse.json({ authUrl, nonce });
  } catch {
    return apiError('Unauthorized', 401);
  }
}
