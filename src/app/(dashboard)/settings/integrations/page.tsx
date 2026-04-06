'use client';

import { Store, Facebook, CheckCircle, AlertTriangle, RefreshCw } from 'lucide-react';
import { cn } from '@/lib/utils';

const integrations = [
  {
    name: 'Shopify',
    icon: Store,
    iconBg: 'bg-green-100',
    iconColor: 'text-green-600',
    connected: true,
    store: 'acme-commerce.myshopify.com',
    lastSync: '2 minutes ago',
    tokenExpiry: null,
    status: 'healthy' as const,
  },
  {
    name: 'Meta Ads',
    icon: Facebook,
    iconBg: 'bg-blue-100',
    iconColor: 'text-blue-600',
    connected: true,
    store: 'Acme Commerce (act_123456789)',
    lastSync: '5 minutes ago',
    tokenExpiry: '7 days',
    status: 'warning' as const,
  },
];

export default function IntegrationsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-surface-900">Integrations</h2>
        <p className="mt-1 text-sm text-surface-800/60">
          Manage your connected platforms
        </p>
      </div>

      <div className="space-y-4">
        {integrations.map((int) => {
          const Icon = int.icon;
          return (
            <div key={int.name} className="card">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-4">
                  <div className={cn('flex h-12 w-12 items-center justify-center rounded-xl', int.iconBg)}>
                    <Icon className={cn('h-6 w-6', int.iconColor)} />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold text-surface-900">{int.name}</h3>
                      {int.connected && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-700">
                          <CheckCircle className="h-3 w-3" /> Connected
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-sm text-surface-800/60">{int.store}</p>
                    <p className="text-xs text-surface-800/40">Last synced: {int.lastSync}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  {int.tokenExpiry && (
                    <span className="inline-flex items-center gap-1 rounded-lg bg-amber-100 px-3 py-1.5 text-xs font-medium text-amber-700">
                      <AlertTriangle className="h-3 w-3" />
                      Token expires in {int.tokenExpiry}
                    </span>
                  )}
                  <button className="btn-secondary gap-2">
                    <RefreshCw className="h-3.5 w-3.5" />
                    Reconnect
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
