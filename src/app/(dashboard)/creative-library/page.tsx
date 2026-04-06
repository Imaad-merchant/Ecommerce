'use client';

import { useState } from 'react';
import { Search, Filter, Grid, List } from 'lucide-react';
import { cn } from '@/lib/utils';

const creatives = [
  { id: '1', product: 'Summer Dress', headline: 'Join 10,000+ Happy Customers', copy: 'Our best-selling summer dress is back in stock. Rated 4.9/5 by customers who love the lightweight fabric.', angle: 'Social Proof', demographic: 'W25-34', score: 87, roas: 4.21, ctr: 3.12, impressions: 14200, status: 'WINNER' },
  { id: '2', product: 'Summer Dress', headline: 'The Dress That Broke Instagram', copy: 'Over 50 influencers wearing our boho maxi dress this summer. The most tagged fashion item of the month.', angle: 'Social Proof', demographic: 'W18-34', score: 81, roas: 3.67, ctr: 3.21, impressions: 15200, status: 'ACTIVE' },
  { id: '3', product: 'Running Shoes', headline: 'Last Chance: 40% Off Ends Tonight', copy: 'Premium running shoes at prices you won\'t see again this year. Free shipping included.', angle: 'Urgency', demographic: 'M25-44', score: 79, roas: 3.87, ctr: 2.84, impressions: 11800, status: 'ACTIVE' },
  { id: '4', product: 'Baby Products', headline: 'What This Mom Found Changed Everything', copy: 'Discover why thousands of parents are switching to our all-natural baby products.', angle: 'Curiosity', demographic: 'W25-34', score: 83, roas: 3.95, ctr: 3.45, impressions: 13100, status: 'ACTIVE' },
  { id: '5', product: 'Backpack', headline: 'Tired of Cheap Backpacks That Break?', copy: 'Military-grade backpack survived 500+ customer adventures. Waterproof, tearproof, lifetime guarantee.', angle: 'Problem-Solution', demographic: 'M18-34', score: 76, roas: 3.34, ctr: 2.67, impressions: 10500, status: 'ACTIVE' },
  { id: '6', product: 'Pillows', headline: 'Sleep Better Starting Tonight', copy: 'Organic cotton pillows designed by sleep scientists for the deepest, most restful sleep.', angle: 'Benefit-Led', demographic: 'W35-44', score: 72, roas: 3.12, ctr: 2.46, impressions: 9800, status: 'FATIGUED' },
  { id: '7', product: 'Wallet', headline: 'Limited Edition: Only 200 Left', copy: 'Artisan leather wallet, handcrafted in Italy. Each piece uniquely numbered.', angle: 'Urgency', demographic: 'M35-54', score: 45, roas: 0.89, ctr: 0.92, impressions: 7200, status: 'KILLED' },
  { id: '8', product: 'Coffee', headline: 'Your Morning Routine Is Missing This', copy: 'Adaptogenic coffee blend with sustained energy. Organic mushroom extracts and fair-trade beans.', angle: 'Benefit-Led', demographic: 'Adults 25-44', score: 69, roas: 2.89, ctr: 2.11, impressions: 8900, status: 'ACTIVE' },
];

const products = [...new Set(creatives.map((c) => c.product))];
const angleColors: Record<string, string> = {
  'Social Proof': '#8b5cf6',
  'Urgency': '#ef4444',
  'Benefit-Led': '#3b82f6',
  'Curiosity': '#f59e0b',
  'Problem-Solution': '#10b981',
};

const statusStyles: Record<string, string> = {
  ACTIVE: 'bg-green-100 text-green-700',
  WINNER: 'bg-brand-100 text-brand-700',
  FATIGUED: 'bg-amber-100 text-amber-700',
  KILLED: 'bg-red-100 text-red-700',
};

export default function CreativeLibraryPage() {
  const [search, setSearch] = useState('');
  const [productFilter, setProductFilter] = useState('ALL');

  const filtered = creatives.filter((c) => {
    if (productFilter !== 'ALL' && c.product !== productFilter) return false;
    if (search && !c.headline.toLowerCase().includes(search.toLowerCase()) && !c.copy.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  // Group by product
  const grouped = filtered.reduce<Record<string, typeof creatives>>((acc, c) => {
    if (!acc[c.product]) acc[c.product] = [];
    acc[c.product].push(c);
    return acc;
  }, {});

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-surface-900">Creative Library</h2>
        <p className="mt-1 text-sm text-surface-800/60">
          All generated ad variants organized by product
        </p>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-surface-800/40" />
          <input
            type="text"
            placeholder="Search creatives..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="input pl-10"
          />
        </div>
        <select
          value={productFilter}
          onChange={(e) => setProductFilter(e.target.value)}
          className="input w-auto"
        >
          <option value="ALL">All Products</option>
          {products.map((p) => (
            <option key={p} value={p}>{p}</option>
          ))}
        </select>
      </div>

      {Object.entries(grouped).map(([product, items]) => (
        <div key={product}>
          <h3 className="mb-3 text-lg font-semibold text-surface-900">{product}</h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {items.map((c) => (
              <div key={c.id} className="card space-y-3 transition-shadow hover:shadow-md">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className="rounded-full px-2 py-0.5 text-xs font-medium"
                      style={{ backgroundColor: (angleColors[c.angle] || '#6b7280') + '20', color: angleColors[c.angle] || '#6b7280' }}
                    >
                      {c.angle}
                    </span>
                    <span className={cn('rounded-full px-2 py-0.5 text-xs font-medium', statusStyles[c.status])}>
                      {c.status}
                    </span>
                  </div>
                  <span className="rounded-full bg-brand-100 px-2 py-0.5 text-xs font-semibold text-brand-700">
                    {c.score}/100
                  </span>
                </div>
                <div>
                  <p className="text-sm font-semibold text-surface-900">{c.headline}</p>
                  <p className="mt-1 text-xs text-surface-800/60 line-clamp-2">{c.copy}</p>
                </div>
                <p className="text-xs text-surface-800/40">{c.demographic}</p>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div>
                    <p className="text-surface-800/50">ROAS</p>
                    <p className="font-semibold text-surface-900">{c.roas}x</p>
                  </div>
                  <div>
                    <p className="text-surface-800/50">CTR</p>
                    <p className="font-semibold text-surface-900">{c.ctr}%</p>
                  </div>
                  <div>
                    <p className="text-surface-800/50">Impr.</p>
                    <p className="font-semibold text-surface-900">{(c.impressions / 1000).toFixed(1)}K</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
