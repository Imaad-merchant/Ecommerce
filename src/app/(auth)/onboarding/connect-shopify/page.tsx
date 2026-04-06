'use client';

import Link from 'next/link';
import ConnectShopify from '@/components/onboarding/connect-shopify';
import { ArrowRight } from 'lucide-react';

export default function OnboardingShopifyPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-surface-50 px-4 py-8">
      {/* Progress */}
      <div className="mb-8 flex items-center gap-3">
        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-600 text-sm font-bold text-white">
          1
        </div>
        <div className="h-0.5 w-12 bg-surface-200" />
        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-surface-200 text-sm font-bold text-surface-800/40">
          2
        </div>
        <div className="h-0.5 w-12 bg-surface-200" />
        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-surface-200 text-sm font-bold text-surface-800/40">
          3
        </div>
      </div>

      <ConnectShopify />

      <div className="mt-6 flex items-center gap-4">
        <Link href="/onboarding/connect-meta" className="inline-flex items-center gap-1 text-sm font-medium text-brand-600 hover:text-brand-700">
          Skip for now <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </div>
  );
}
