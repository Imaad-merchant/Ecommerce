'use client';

import { useState } from 'react';
import { ArrowRight, CheckCircle, Facebook } from 'lucide-react';

export default function ConnectMeta() {
  const [connected, setConnected] = useState(false);

  return (
    <div className="mx-auto w-full max-w-md">
      <div className="card text-center">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-blue-100">
          <Facebook className="h-8 w-8 text-blue-600" />
        </div>
        <h2 className="text-xl font-bold text-surface-900">Connect Meta Ads</h2>
        <p className="mt-2 text-sm text-surface-800/60">
          Link your Meta Business account to enable autonomous campaign management.
        </p>

        <div className="mt-6">
          <button
            onClick={() => setConnected(true)}
            disabled={connected}
            className="btn-primary w-full gap-2"
          >
            {connected ? (
              <>
                <CheckCircle className="h-4 w-4" />
                Account Connected
              </>
            ) : (
              <>
                Connect Ad Account
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </div>

        <div className="mt-6 space-y-2 text-left text-xs text-surface-800/50">
          <p className="flex items-center gap-2"><CheckCircle className="h-3 w-3 text-green-500" /> Manage campaigns, adsets, and ads</p>
          <p className="flex items-center gap-2"><CheckCircle className="h-3 w-3 text-green-500" /> Real-time performance data via API</p>
          <p className="flex items-center gap-2"><CheckCircle className="h-3 w-3 text-green-500" /> Automated budget and bid optimization</p>
        </div>
      </div>
    </div>
  );
}
