'use client';

import Link from 'next/link';
import ConnectMeta from '@/components/onboarding/connect-meta';
import { ArrowRight } from 'lucide-react';

export default function OnboardingMetaPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-surface-50 px-4 py-8">
      {/* Progress */}
      <div className="mb-8 flex items-center gap-3">
        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-green-500 text-sm font-bold text-white">
          <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
          </svg>
        </div>
        <div className="h-0.5 w-12 bg-brand-500" />
        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-600 text-sm font-bold text-white">
          2
        </div>
        <div className="h-0.5 w-12 bg-surface-200" />
        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-surface-200 text-sm font-bold text-surface-800/40">
          3
        </div>
      </div>

      <ConnectMeta />

      <div className="mt-6 flex items-center gap-4">
        <Link href="/" className="inline-flex items-center gap-1 text-sm font-medium text-brand-600 hover:text-brand-700">
          Skip to Dashboard <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </div>
  );
}
