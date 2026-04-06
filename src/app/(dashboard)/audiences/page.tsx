'use client';

import { useState } from 'react';
import { Plus, AlertTriangle, Users, Search } from 'lucide-react';
import { cn } from '@/lib/utils';

const audiences = [
  { id: '1', name: 'W25-34 Interest Stack', type: 'Interest', size: 1200000, roas: 4.12, cpa: 14.2, overlap: { audience: 'W25-34 Lookalike 1%', pct: 32 } },
  { id: '2', name: 'W25-34 Lookalike 1%', type: 'Lookalike', size: 2100000, roas: 3.87, cpa: 16.8, overlap: { audience: 'W25-34 Interest Stack', pct: 32 } },
  { id: '3', name: 'Retargeting 7d', type: 'Retargeting', size: 45000, roas: 5.21, cpa: 9.5, overlap: null },
  { id: '4', name: 'M25-44 Broad', type: 'Broad', size: 8500000, roas: 2.34, cpa: 22.1, overlap: null },
  { id: '5', name: 'Cart Abandoners 14d', type: 'Retargeting', size: 12000, roas: 6.87, cpa: 7.2, overlap: null },
  { id: '6', name: 'W45-54 Interest', type: 'Interest', size: 890000, roas: 1.89, cpa: 28.4, overlap: { audience: 'W45-54 Lookalike', pct: 18 } },
  { id: '7', name: 'Past Purchasers 90d', type: 'Custom', size: 8200, roas: 4.56, cpa: 11.3, overlap: null },
  { id: '8', name: 'Video Viewers 50%+', type: 'Engagement', size: 67000, roas: 3.21, cpa: 18.9, overlap: null },
];

const typeStyles: Record<string, string> = {
  Interest: 'bg-blue-100 text-blue-700',
  Lookalike: 'bg-purple-100 text-purple-700',
  Retargeting: 'bg-green-100 text-green-700',
  Broad: 'bg-surface-100 text-surface-800',
  Custom: 'bg-amber-100 text-amber-700',
  Engagement: 'bg-pink-100 text-pink-700',
};

function formatSize(n: number) {
  if (n >= 1000000) return `${(n / 1000000).toFixed(1)}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(0)}K`;
  return n.toString();
}

export default function AudiencesPage() {
  const [search, setSearch] = useState('');
  const filtered = audiences.filter((a) =>
    a.name.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-surface-900">Audiences</h2>
          <p className="mt-1 text-sm text-surface-800/60">
            Manage targeting audiences and monitor overlap
          </p>
        </div>
        <div className="flex gap-2">
          <button className="btn-secondary gap-2">
            <Users className="h-4 w-4" />
            Create Lookalike
          </button>
          <button className="btn-primary gap-2">
            <Plus className="h-4 w-4" />
            Create Retargeting
          </button>
        </div>
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-surface-800/40" />
        <input
          type="text"
          placeholder="Search audiences..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="input pl-10"
        />
      </div>

      <div className="overflow-x-auto rounded-xl border border-surface-200 bg-white">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-surface-200 bg-surface-50">
              <th className="px-4 py-3 text-left font-medium text-surface-800/60">Audience</th>
              <th className="px-4 py-3 text-left font-medium text-surface-800/60">Type</th>
              <th className="px-4 py-3 text-right font-medium text-surface-800/60">Size</th>
              <th className="px-4 py-3 text-right font-medium text-surface-800/60">ROAS</th>
              <th className="px-4 py-3 text-right font-medium text-surface-800/60">CPA</th>
              <th className="px-4 py-3 text-left font-medium text-surface-800/60">Overlap Warning</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((a) => (
              <tr key={a.id} className="border-b border-surface-200 last:border-0 hover:bg-surface-50 transition-colors">
                <td className="px-4 py-3 font-medium text-surface-900">{a.name}</td>
                <td className="px-4 py-3">
                  <span className={cn('rounded-full px-2 py-0.5 text-xs font-medium', typeStyles[a.type])}>
                    {a.type}
                  </span>
                </td>
                <td className="px-4 py-3 text-right text-surface-800">{formatSize(a.size)}</td>
                <td className="px-4 py-3 text-right font-semibold text-surface-900">{a.roas}x</td>
                <td className="px-4 py-3 text-right text-surface-800">${a.cpa}</td>
                <td className="px-4 py-3">
                  {a.overlap ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-700">
                      <AlertTriangle className="h-3 w-3" />
                      {a.overlap.pct}% overlap with {a.overlap.audience}
                    </span>
                  ) : (
                    <span className="text-xs text-surface-800/30">None</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
