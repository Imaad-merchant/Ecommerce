'use client';

import { useState } from 'react';
import { Plus, Filter } from 'lucide-react';
import VariantCard from '@/components/dashboard/variant-card';
import { cn } from '@/lib/utils';

type Status = 'ALL' | 'ACTIVE' | 'WINNER' | 'FATIGUED' | 'KILLED';

const angles = [
  { name: 'Social Proof', color: '#8b5cf6' },
  { name: 'Urgency', color: '#ef4444' },
  { name: 'Benefit-Led', color: '#3b82f6' },
  { name: 'Curiosity', color: '#f59e0b' },
  { name: 'Problem-Solution', color: '#10b981' },
];

const variants = [
  { headline: 'Join 10,000+ Happy Customers', primaryText: 'Our best-selling summer dress is back in stock. Rated 4.9/5 by customers who love the lightweight fabric and flattering fit.', angle: 'Social Proof', angleColor: '#8b5cf6', score: 87, demographic: 'Women 25-34', roas: 4.21, ctr: 3.12, spend: 234, budgetShare: 18, impressions: 14200, clicks: 443, sparklineData: [2.8, 2.9, 3.0, 3.1, 3.2, 3.1, 3.12], status: 'WINNER' as const },
  { headline: 'Last Chance: 40% Off Ends Tonight', primaryText: 'Don\'t miss our biggest sale of the season. Premium running shoes at prices you won\'t see again this year. Free shipping included.', angle: 'Urgency', angleColor: '#ef4444', score: 79, demographic: 'Men 25-44', roas: 3.87, ctr: 2.84, spend: 189, budgetShare: 15, impressions: 11800, clicks: 335, sparklineData: [2.5, 2.6, 2.7, 2.8, 2.9, 2.8, 2.84], status: 'ACTIVE' as const },
  { headline: 'Sleep Better Starting Tonight', primaryText: 'Our organic cotton pillows are designed by sleep scientists to give you the deepest, most restful sleep of your life.', angle: 'Benefit-Led', angleColor: '#3b82f6', score: 72, demographic: 'Women 35-44', roas: 3.12, ctr: 2.46, spend: 156, budgetShare: 12, impressions: 9800, clicks: 241, sparklineData: [3.2, 3.1, 2.9, 2.8, 2.6, 2.5, 2.46], status: 'FATIGUED' as const },
  { headline: 'What This Mom Found Changed Everything', primaryText: 'Discover why thousands of parents are switching to our all-natural baby products. The secret? Zero harmful chemicals, 100% results.', angle: 'Curiosity', angleColor: '#f59e0b', score: 83, demographic: 'Women 25-34', roas: 3.95, ctr: 3.45, spend: 201, budgetShare: 16, impressions: 13100, clicks: 452, sparklineData: [3.1, 3.2, 3.3, 3.4, 3.5, 3.4, 3.45], status: 'ACTIVE' as const },
  { headline: 'Tired of Cheap Backpacks That Break?', primaryText: 'Our military-grade backpack survived 500+ customer adventures. Waterproof, tearproof, and backed by our lifetime guarantee.', angle: 'Problem-Solution', angleColor: '#10b981', score: 76, demographic: 'Men 18-34', roas: 3.34, ctr: 2.67, spend: 178, budgetShare: 14, impressions: 10500, clicks: 280, sparklineData: [2.4, 2.5, 2.5, 2.6, 2.6, 2.7, 2.67], status: 'ACTIVE' as const },
  { headline: 'Limited Edition: Only 200 Left', primaryText: 'Our artisan leather wallet, handcrafted in Italy, is selling fast. Each piece is uniquely numbered. Don\'t wait.', angle: 'Urgency', angleColor: '#ef4444', score: 45, demographic: 'Men 35-54', roas: 0.89, ctr: 0.92, spend: 89, budgetShare: 5, impressions: 7200, clicks: 66, sparklineData: [1.4, 1.3, 1.2, 1.1, 1.0, 0.9, 0.92], status: 'KILLED' as const },
  { headline: 'The Dress That Broke Instagram', primaryText: 'Over 50 influencers are wearing our new boho maxi dress this summer. See why it\'s the most tagged fashion item of the month.', angle: 'Social Proof', angleColor: '#8b5cf6', score: 81, demographic: 'Women 18-34', roas: 3.67, ctr: 3.21, spend: 212, budgetShare: 17, impressions: 15200, clicks: 488, sparklineData: [2.9, 3.0, 3.1, 3.1, 3.2, 3.2, 3.21], status: 'ACTIVE' as const },
  { headline: 'Your Morning Routine Is Missing This', primaryText: 'Our adaptogenic coffee blend gives you sustained energy without the crash. Made with organic mushroom extracts and fair-trade beans.', angle: 'Benefit-Led', angleColor: '#3b82f6', score: 69, demographic: 'Adults 25-44', roas: 2.89, ctr: 2.11, spend: 134, budgetShare: 8, impressions: 8900, clicks: 188, sparklineData: [2.3, 2.3, 2.2, 2.2, 2.1, 2.1, 2.11], status: 'ACTIVE' as const },
];

export default function VariantsPage() {
  const [statusFilter, setStatusFilter] = useState<Status>('ALL');
  const [angleFilter, setAngleFilter] = useState('ALL');

  const filtered = variants.filter((v) => {
    if (statusFilter !== 'ALL' && v.status !== statusFilter) return false;
    if (angleFilter !== 'ALL' && v.angle !== angleFilter) return false;
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-surface-900">Variants</h2>
          <p className="mt-1 text-sm text-surface-800/60">
            {variants.length} total variants across all campaigns
          </p>
        </div>
        <button className="btn-primary gap-2">
          <Plus className="h-4 w-4" />
          Generate New
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <Filter className="h-4 w-4 text-surface-800/40" />
        <div className="flex flex-wrap gap-1.5">
          {(['ALL', 'ACTIVE', 'WINNER', 'FATIGUED', 'KILLED'] as Status[]).map((s) => (
            <button
              key={s}
              onClick={() => setStatusFilter(s)}
              className={cn(
                'rounded-full px-3 py-1 text-xs font-medium transition-colors',
                statusFilter === s
                  ? 'bg-brand-600 text-white'
                  : 'bg-surface-100 text-surface-800/60 hover:bg-surface-200'
              )}
            >
              {s}
            </button>
          ))}
        </div>
        <div className="h-4 w-px bg-surface-200" />
        <div className="flex flex-wrap gap-1.5">
          <button
            onClick={() => setAngleFilter('ALL')}
            className={cn(
              'rounded-full px-3 py-1 text-xs font-medium transition-colors',
              angleFilter === 'ALL'
                ? 'bg-brand-600 text-white'
                : 'bg-surface-100 text-surface-800/60 hover:bg-surface-200'
            )}
          >
            All Angles
          </button>
          {angles.map((a) => (
            <button
              key={a.name}
              onClick={() => setAngleFilter(a.name)}
              className={cn(
                'rounded-full px-3 py-1 text-xs font-medium transition-colors',
                angleFilter === a.name
                  ? 'text-white'
                  : 'bg-surface-100 text-surface-800/60 hover:bg-surface-200'
              )}
              style={angleFilter === a.name ? { backgroundColor: a.color } : {}}
            >
              {a.name}
            </button>
          ))}
        </div>
      </div>

      {/* Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        {filtered.map((v, i) => (
          <VariantCard key={i} {...v} />
        ))}
      </div>

      {filtered.length === 0 && (
        <div className="py-12 text-center text-sm text-surface-800/40">
          No variants match the selected filters.
        </div>
      )}
    </div>
  );
}
