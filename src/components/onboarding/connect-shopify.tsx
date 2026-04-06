'use client';

import { useState } from 'react';
import { Store, ArrowRight, CheckCircle } from 'lucide-react';

export default function ConnectShopify() {
  const [domain, setDomain] = useState('');
  const [connecting, setConnecting] = useState(false);

  return (
    <div className="mx-auto w-full max-w-md">
      <div className="card text-center">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-green-100">
          <Store className="h-8 w-8 text-green-600" />
        </div>
        <h2 className="text-xl font-bold text-surface-900">Connect Shopify</h2>
        <p className="mt-2 text-sm text-surface-800/60">
          Enter your Shopify store domain to sync products, orders, and revenue data.
        </p>

        <div className="mt-6 space-y-4">
          <div className="text-left">
            <label className="label" htmlFor="shopify-domain">Store domain</label>
            <div className="mt-1 flex">
              <input
                id="shopify-domain"
                type="text"
                placeholder="your-store"
                value={domain}
                onChange={(e) => setDomain(e.target.value)}
                className="input rounded-r-none"
              />
              <span className="inline-flex items-center rounded-r-lg border border-l-0 border-surface-200 bg-surface-50 px-3 text-sm text-surface-800/60">
                .myshopify.com
              </span>
            </div>
          </div>

          <button
            onClick={() => setConnecting(true)}
            disabled={!domain || connecting}
            className="btn-primary w-full gap-2"
          >
            {connecting ? (
              <>
                <CheckCircle className="h-4 w-4" />
                Connected
              </>
            ) : (
              <>
                Connect Store
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </div>

        <div className="mt-6 space-y-2 text-left text-xs text-surface-800/50">
          <p className="flex items-center gap-2"><CheckCircle className="h-3 w-3 text-green-500" /> Read-only access to products and orders</p>
          <p className="flex items-center gap-2"><CheckCircle className="h-3 w-3 text-green-500" /> Revenue data synced every 5 minutes</p>
          <p className="flex items-center gap-2"><CheckCircle className="h-3 w-3 text-green-500" /> Disconnect anytime from Settings</p>
        </div>
      </div>
    </div>
  );
}
