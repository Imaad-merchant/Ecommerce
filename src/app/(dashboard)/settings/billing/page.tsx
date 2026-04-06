'use client';

import { Check, Zap } from 'lucide-react';
import { cn } from '@/lib/utils';

const plans = [
  {
    name: 'Starter',
    price: '$299',
    period: '/mo',
    description: 'For small stores getting started with automation',
    features: ['Up to $10K ad spend', '5 products', 'Basic analytics', 'Email support', 'Daily optimization cycles'],
    current: false,
  },
  {
    name: 'Growth',
    price: '$799',
    period: '/mo',
    description: 'For growing brands scaling their ad operations',
    features: ['Up to $50K ad spend', '25 products', 'Advanced analytics', 'Priority support', 'Hourly optimization', 'Custom audiences', 'Attribution models'],
    current: true,
    popular: true,
  },
  {
    name: 'Scale',
    price: '2%',
    period: 'of ad spend',
    description: 'For high-volume advertisers with unlimited needs',
    features: ['Unlimited ad spend', 'Unlimited products', 'Full analytics suite', 'Dedicated CSM', 'Real-time optimization', 'Custom integrations', 'SLA guarantee', 'White-label option'],
    current: false,
  },
];

export default function BillingPage() {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-surface-900">Billing & Plans</h2>
        <p className="mt-1 text-sm text-surface-800/60">
          Manage your subscription and usage
        </p>
      </div>

      {/* Usage */}
      <div className="card">
        <h3 className="text-sm font-semibold text-surface-900">Current Usage</h3>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <p className="text-xs text-surface-800/50">Ad Spend (this month)</p>
            <p className="mt-1 text-lg font-bold text-surface-900">$23,450</p>
            <div className="mt-2 h-2 rounded-full bg-surface-100">
              <div className="h-2 rounded-full bg-brand-500" style={{ width: '47%' }} />
            </div>
            <p className="mt-1 text-xs text-surface-800/40">$23,450 / $50,000 limit</p>
          </div>
          <div>
            <p className="text-xs text-surface-800/50">Products</p>
            <p className="mt-1 text-lg font-bold text-surface-900">12</p>
            <div className="mt-2 h-2 rounded-full bg-surface-100">
              <div className="h-2 rounded-full bg-brand-500" style={{ width: '48%' }} />
            </div>
            <p className="mt-1 text-xs text-surface-800/40">12 / 25 limit</p>
          </div>
          <div>
            <p className="text-xs text-surface-800/50">Billing Period</p>
            <p className="mt-1 text-lg font-bold text-surface-900">Apr 1-30</p>
            <p className="mt-2 text-xs text-surface-800/40">Next invoice: May 1, 2026</p>
          </div>
        </div>
      </div>

      {/* Plans */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
        {plans.map((plan) => (
          <div
            key={plan.name}
            className={cn(
              'relative rounded-xl border-2 p-6 transition-shadow',
              plan.current
                ? 'border-brand-500 shadow-lg shadow-brand-500/10'
                : 'border-surface-200 hover:border-brand-300'
            )}
          >
            {plan.popular && (
              <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-brand-600 px-3 py-0.5 text-[10px] font-bold uppercase text-white">
                Current Plan
              </span>
            )}
            <h3 className="text-lg font-bold text-surface-900">{plan.name}</h3>
            <div className="mt-2 flex items-baseline gap-1">
              <span className="text-3xl font-bold text-surface-900">{plan.price}</span>
              <span className="text-sm text-surface-800/50">{plan.period}</span>
            </div>
            <p className="mt-2 text-sm text-surface-800/60">{plan.description}</p>
            <ul className="mt-6 space-y-2">
              {plan.features.map((f) => (
                <li key={f} className="flex items-center gap-2 text-sm text-surface-800/70">
                  <Check className="h-4 w-4 shrink-0 text-green-500" />
                  {f}
                </li>
              ))}
            </ul>
            <button
              className={cn(
                'mt-6 w-full rounded-lg px-4 py-2.5 text-sm font-medium transition-colors',
                plan.current
                  ? 'border border-surface-200 bg-surface-50 text-surface-800/60 cursor-default'
                  : 'bg-brand-600 text-white hover:bg-brand-700'
              )}
              disabled={plan.current}
            >
              {plan.current ? 'Current Plan' : 'Upgrade'}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
