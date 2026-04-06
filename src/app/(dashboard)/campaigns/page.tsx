'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  Plus,
  Search,
  Zap,
  Clock,
  ChevronRight,
  X,
  ArrowRight,
} from 'lucide-react';
import { cn } from '@/lib/utils';

const campaigns = [
  { id: '1', name: 'Summer Collection', status: 'ACTIVE', budget: 500, spendToday: 187, roas: 4.21, conversions: 34, dco: true, dayparting: true },
  { id: '2', name: 'Back to School', status: 'ACTIVE', budget: 350, spendToday: 142, roas: 3.87, conversions: 28, dco: true, dayparting: false },
  { id: '3', name: 'Flash Sale - July', status: 'PAUSED', budget: 200, spendToday: 0, roas: 2.14, conversions: 0, dco: false, dayparting: false },
  { id: '4', name: 'New Arrivals Q3', status: 'ACTIVE', budget: 750, spendToday: 312, roas: 3.56, conversions: 51, dco: true, dayparting: true },
  { id: '5', name: 'Brand Awareness', status: 'ACTIVE', budget: 400, spendToday: 198, roas: 2.89, conversions: 22, dco: false, dayparting: true },
  { id: '6', name: 'Holiday Preview', status: 'DRAFT', budget: 600, spendToday: 0, roas: 0, conversions: 0, dco: true, dayparting: false },
  { id: '7', name: 'Retargeting - Cart', status: 'ACTIVE', budget: 250, spendToday: 108, roas: 5.12, conversions: 41, dco: false, dayparting: false },
];

const statusStyles: Record<string, string> = {
  ACTIVE: 'bg-green-100 text-green-700',
  PAUSED: 'bg-amber-100 text-amber-700',
  DRAFT: 'bg-surface-100 text-surface-800',
};

const products = [
  'Summer Dress',
  'Running Shoes',
  'Backpack Pro',
  'Wireless Earbuds',
  'Yoga Mat Premium',
];

export default function CampaignsPage() {
  const [search, setSearch] = useState('');
  const [builderOpen, setBuilderOpen] = useState(false);
  const [builderStep, setBuilderStep] = useState(0);
  const [selectedProduct, setSelectedProduct] = useState('');
  const [dcoEnabled, setDcoEnabled] = useState(true);

  const filtered = campaigns.filter((c) =>
    c.name.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-surface-900">Campaigns</h2>
          <p className="mt-1 text-sm text-surface-800/60">
            Manage and monitor your ad campaigns
          </p>
        </div>
        <button
          onClick={() => { setBuilderOpen(true); setBuilderStep(0); }}
          className="btn-primary gap-2"
        >
          <Plus className="h-4 w-4" />
          New Campaign
        </button>
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-surface-800/40" />
        <input
          type="text"
          placeholder="Search campaigns..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="input pl-10"
        />
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-xl border border-surface-200 bg-white">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-surface-200 bg-surface-50">
              <th className="px-4 py-3 text-left font-medium text-surface-800/60">Campaign</th>
              <th className="px-4 py-3 text-left font-medium text-surface-800/60">Status</th>
              <th className="px-4 py-3 text-right font-medium text-surface-800/60">Budget</th>
              <th className="px-4 py-3 text-right font-medium text-surface-800/60">Spend Today</th>
              <th className="px-4 py-3 text-right font-medium text-surface-800/60">ROAS</th>
              <th className="px-4 py-3 text-right font-medium text-surface-800/60">Conversions</th>
              <th className="px-4 py-3 text-center font-medium text-surface-800/60">Features</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {filtered.map((c) => (
              <tr key={c.id} className="border-b border-surface-200 last:border-0 hover:bg-surface-50 transition-colors">
                <td className="px-4 py-3">
                  <Link href={`/campaigns/${c.id}`} className="font-medium text-surface-900 hover:text-brand-600">
                    {c.name}
                  </Link>
                </td>
                <td className="px-4 py-3">
                  <span className={cn('rounded-full px-2 py-0.5 text-xs font-medium', statusStyles[c.status])}>
                    {c.status}
                  </span>
                </td>
                <td className="px-4 py-3 text-right text-surface-800">${c.budget}/day</td>
                <td className="px-4 py-3 text-right text-surface-800">${c.spendToday}</td>
                <td className="px-4 py-3 text-right font-semibold text-surface-900">
                  {c.roas > 0 ? `${c.roas}x` : '-'}
                </td>
                <td className="px-4 py-3 text-right text-surface-800">{c.conversions || '-'}</td>
                <td className="px-4 py-3">
                  <div className="flex items-center justify-center gap-1.5">
                    {c.dco && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-purple-100 px-2 py-0.5 text-[10px] font-semibold text-purple-700">
                        <Zap className="h-3 w-3" /> DCO
                      </span>
                    )}
                    {c.dayparting && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-semibold text-blue-700">
                        <Clock className="h-3 w-3" /> Daypart
                      </span>
                    )}
                  </div>
                </td>
                <td className="px-4 py-3">
                  <Link href={`/campaigns/${c.id}`} className="text-surface-800/40 hover:text-brand-600">
                    <ChevronRight className="h-4 w-4" />
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Campaign Builder Modal */}
      {builderOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-surface-900">New Campaign</h3>
              <button onClick={() => setBuilderOpen(false)} className="text-surface-800/40 hover:text-surface-900">
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Steps indicator */}
            <div className="mt-4 flex items-center gap-2">
              {[0, 1, 2].map((s) => (
                <div key={s} className={cn('h-1 flex-1 rounded-full', s <= builderStep ? 'bg-brand-500' : 'bg-surface-200')} />
              ))}
            </div>

            {builderStep === 0 && (
              <div className="mt-6 space-y-4">
                <p className="text-sm text-surface-800/60">Select a product to promote</p>
                <div className="space-y-2">
                  {products.map((p) => (
                    <button
                      key={p}
                      onClick={() => setSelectedProduct(p)}
                      className={cn(
                        'w-full rounded-lg border px-4 py-3 text-left text-sm font-medium transition-colors',
                        selectedProduct === p
                          ? 'border-brand-500 bg-brand-50 text-brand-700'
                          : 'border-surface-200 text-surface-800 hover:border-brand-300'
                      )}
                    >
                      {p}
                    </button>
                  ))}
                </div>
                <button
                  onClick={() => setBuilderStep(1)}
                  disabled={!selectedProduct}
                  className="btn-primary w-full gap-2"
                >
                  Continue <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            )}

            {builderStep === 1 && (
              <div className="mt-6 space-y-4">
                <p className="text-sm text-surface-800/60">Configure campaign settings</p>
                <div>
                  <label className="label">Campaign Name</label>
                  <input
                    type="text"
                    defaultValue={`${selectedProduct} - Auto`}
                    className="input mt-1"
                  />
                </div>
                <div>
                  <label className="label">Daily Budget</label>
                  <input type="number" defaultValue={300} className="input mt-1" />
                </div>
                <div className="flex items-center justify-between rounded-lg border border-surface-200 px-4 py-3">
                  <div>
                    <p className="text-sm font-medium text-surface-900">Enable DCO</p>
                    <p className="text-xs text-surface-800/50">AI generates and tests creative variants</p>
                  </div>
                  <button
                    onClick={() => setDcoEnabled(!dcoEnabled)}
                    className={cn(
                      'h-6 w-11 rounded-full transition-colors',
                      dcoEnabled ? 'bg-brand-500' : 'bg-surface-200'
                    )}
                  >
                    <span className={cn('block h-5 w-5 rounded-full bg-white shadow transition-transform', dcoEnabled ? 'translate-x-5' : 'translate-x-0.5')} />
                  </button>
                </div>
                <button onClick={() => setBuilderStep(2)} className="btn-primary w-full gap-2">
                  Continue <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            )}

            {builderStep === 2 && (
              <div className="mt-6 space-y-4 text-center">
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-green-100">
                  <Zap className="h-8 w-8 text-green-600" />
                </div>
                <h4 className="text-lg font-bold text-surface-900">Ready to Launch</h4>
                <p className="text-sm text-surface-800/60">
                  The agent will auto-configure targeting, generate ad variants, and begin optimization for <strong>{selectedProduct}</strong>.
                </p>
                <div className="rounded-lg bg-surface-50 p-4 text-left text-xs text-surface-800/60 space-y-1">
                  <p>- 5 initial copy variants will be generated</p>
                  <p>- Broad targeting with auto-narrowing enabled</p>
                  <p>- Thompson Sampling bandit for budget allocation</p>
                  <p>- Fatigue detection enabled</p>
                </div>
                <button
                  onClick={() => setBuilderOpen(false)}
                  className="btn-primary w-full"
                >
                  Launch Campaign
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
