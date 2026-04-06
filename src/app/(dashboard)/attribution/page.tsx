'use client';

import { useState } from 'react';
import { cn } from '@/lib/utils';

type Model = 'first_click' | 'last_click' | 'linear';

const campaigns = [
  {
    name: 'Summer Collection',
    firstClick: 12400, lastClick: 9800, linear: 11200,
    viewThrough: 3200, clickThrough: 8900,
    newCustomers: 65, returningCustomers: 35,
  },
  {
    name: 'Back to School',
    firstClick: 8900, lastClick: 10200, linear: 9400,
    viewThrough: 2100, clickThrough: 7500,
    newCustomers: 72, returningCustomers: 28,
  },
  {
    name: 'New Arrivals Q3',
    firstClick: 15600, lastClick: 14800, linear: 15100,
    viewThrough: 4500, clickThrough: 11200,
    newCustomers: 58, returningCustomers: 42,
  },
  {
    name: 'Brand Awareness',
    firstClick: 6200, lastClick: 4100, linear: 5200,
    viewThrough: 5800, clickThrough: 2400,
    newCustomers: 81, returningCustomers: 19,
  },
  {
    name: 'Retargeting - Cart',
    firstClick: 3400, lastClick: 8700, linear: 5800,
    viewThrough: 1200, clickThrough: 7200,
    newCustomers: 12, returningCustomers: 88,
  },
];

const modelLabels: Record<Model, string> = {
  first_click: 'First Click',
  last_click: 'Last Click',
  linear: 'Linear',
};

export default function AttributionPage() {
  const [model, setModel] = useState<Model>('last_click');

  const getRevenue = (c: typeof campaigns[0]) => {
    switch (model) {
      case 'first_click': return c.firstClick;
      case 'last_click': return c.lastClick;
      case 'linear': return c.linear;
    }
  };

  const totalRevenue = campaigns.reduce((sum, c) => sum + getRevenue(c), 0);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-surface-900">Attribution</h2>
        <p className="mt-1 text-sm text-surface-800/60">
          Revenue attribution across different models
        </p>
      </div>

      {/* Model Toggle */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium text-surface-800/60">Attribution Model:</span>
        <div className="inline-flex rounded-lg bg-surface-100 p-1">
          {(Object.keys(modelLabels) as Model[]).map((m) => (
            <button
              key={m}
              onClick={() => setModel(m)}
              className={cn(
                'rounded-md px-4 py-1.5 text-sm font-medium transition-colors',
                model === m
                  ? 'bg-white text-surface-900 shadow-sm'
                  : 'text-surface-800/60 hover:text-surface-900'
              )}
            >
              {modelLabels[m]}
            </button>
          ))}
        </div>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="card">
          <p className="text-sm text-surface-800/60">Total Attributed Revenue</p>
          <p className="mt-1 text-2xl font-bold text-surface-900">${totalRevenue.toLocaleString()}</p>
          <p className="mt-1 text-xs text-surface-800/40">{modelLabels[model]} model</p>
        </div>
        <div className="card">
          <p className="text-sm text-surface-800/60">Blended ROAS</p>
          <p className="mt-1 text-2xl font-bold text-surface-900">3.42x</p>
          <p className="mt-1 text-xs text-surface-800/40">View-through + Click-through</p>
        </div>
        <div className="card">
          <p className="text-sm text-surface-800/60">New vs Returning</p>
          <div className="mt-2 flex items-center gap-2">
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-surface-100">
              <div className="h-2 rounded-full bg-brand-500" style={{ width: '58%' }} />
            </div>
            <span className="text-xs font-medium text-surface-800">58% New</span>
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-xl border border-surface-200 bg-white">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-surface-200 bg-surface-50">
              <th className="px-4 py-3 text-left font-medium text-surface-800/60">Campaign</th>
              <th className="px-4 py-3 text-right font-medium text-surface-800/60">
                Revenue ({modelLabels[model]})
              </th>
              <th className="px-4 py-3 text-right font-medium text-surface-800/60">% of Total</th>
              <th className="px-4 py-3 text-right font-medium text-surface-800/60">View-Through</th>
              <th className="px-4 py-3 text-right font-medium text-surface-800/60">Click-Through</th>
              <th className="px-4 py-3 text-left font-medium text-surface-800/60">New vs Returning</th>
            </tr>
          </thead>
          <tbody>
            {campaigns.map((c) => {
              const rev = getRevenue(c);
              const pct = ((rev / totalRevenue) * 100).toFixed(1);
              return (
                <tr key={c.name} className="border-b border-surface-200 last:border-0 hover:bg-surface-50 transition-colors">
                  <td className="px-4 py-3 font-medium text-surface-900">{c.name}</td>
                  <td className="px-4 py-3 text-right font-semibold text-surface-900">
                    ${rev.toLocaleString()}
                  </td>
                  <td className="px-4 py-3 text-right text-surface-800">{pct}%</td>
                  <td className="px-4 py-3 text-right text-surface-800">
                    ${c.viewThrough.toLocaleString()}
                  </td>
                  <td className="px-4 py-3 text-right text-surface-800">
                    ${c.clickThrough.toLocaleString()}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 w-24 overflow-hidden rounded-full bg-surface-100">
                        <div
                          className="h-1.5 rounded-full bg-brand-500"
                          style={{ width: `${c.newCustomers}%` }}
                        />
                      </div>
                      <span className="text-xs text-surface-800/60">
                        {c.newCustomers}% / {c.returningCustomers}%
                      </span>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Model Comparison */}
      <div className="card">
        <h3 className="mb-4 text-sm font-semibold text-surface-900">Model Comparison</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-surface-200">
                <th className="pb-3 text-left font-medium text-surface-800/60">Campaign</th>
                <th className="pb-3 text-right font-medium text-surface-800/60">First Click</th>
                <th className="pb-3 text-right font-medium text-surface-800/60">Last Click</th>
                <th className="pb-3 text-right font-medium text-surface-800/60">Linear</th>
              </tr>
            </thead>
            <tbody>
              {campaigns.map((c) => (
                <tr key={c.name} className="border-b border-surface-200 last:border-0">
                  <td className="py-3 font-medium text-surface-900">{c.name}</td>
                  <td className={cn('py-3 text-right', model === 'first_click' ? 'font-semibold text-brand-600' : 'text-surface-800')}>
                    ${c.firstClick.toLocaleString()}
                  </td>
                  <td className={cn('py-3 text-right', model === 'last_click' ? 'font-semibold text-brand-600' : 'text-surface-800')}>
                    ${c.lastClick.toLocaleString()}
                  </td>
                  <td className={cn('py-3 text-right', model === 'linear' ? 'font-semibold text-brand-600' : 'text-surface-800')}>
                    ${c.linear.toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
