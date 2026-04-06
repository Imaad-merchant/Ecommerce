'use client';

import { RefreshCw, AlertTriangle } from 'lucide-react';
import { LineChart, Line, ResponsiveContainer } from 'recharts';
import { cn } from '@/lib/utils';

type FatigueStatus = 'CRITICAL' | 'WARNING' | 'HEALTHY';

const variants = [
  { id: '1', copy: 'Join 10,000+ Happy Customers - Our best-selling summer dress is back', frequency: 5.2, ctrTrend: [3.2, 3.0, 2.7, 2.4, 2.1, 1.8, 1.6], estFatigueDate: 'Apr 6', status: 'CRITICAL' as FatigueStatus, daysLeft: 1 },
  { id: '2', copy: 'Sleep Better Starting Tonight - Organic cotton pillows by sleep scientists', frequency: 4.1, ctrTrend: [3.2, 3.1, 2.9, 2.8, 2.6, 2.5, 2.46], estFatigueDate: 'Apr 7', status: 'CRITICAL' as FatigueStatus, daysLeft: 2 },
  { id: '3', copy: 'Limited Time Offer - Premium running shoes at unbeatable prices', frequency: 3.8, ctrTrend: [2.5, 2.4, 2.3, 2.1, 2.0, 1.95, 1.89], estFatigueDate: 'Apr 9', status: 'WARNING' as FatigueStatus, daysLeft: 4 },
  { id: '4', copy: 'Customer Favorite - Rated 4.9/5 by thousands of happy buyers', frequency: 3.2, ctrTrend: [2.6, 2.5, 2.5, 2.4, 2.3, 2.2, 2.12], estFatigueDate: 'Apr 11', status: 'WARNING' as FatigueStatus, daysLeft: 6 },
  { id: '5', copy: 'The Dress That Broke Instagram - 50+ influencers wearing it now', frequency: 2.8, ctrTrend: [2.9, 3.0, 3.1, 3.1, 3.0, 3.0, 2.95], estFatigueDate: 'Apr 15', status: 'HEALTHY' as FatigueStatus, daysLeft: 10 },
  { id: '6', copy: 'Tired of Cheap Backpacks That Break? Military-grade durability', frequency: 2.4, ctrTrend: [2.4, 2.5, 2.5, 2.6, 2.6, 2.5, 2.5], estFatigueDate: 'Apr 18', status: 'HEALTHY' as FatigueStatus, daysLeft: 13 },
];

const statusStyles: Record<FatigueStatus, string> = {
  CRITICAL: 'bg-red-100 text-red-700',
  WARNING: 'bg-amber-100 text-amber-700',
  HEALTHY: 'bg-green-100 text-green-700',
};

const statusBorder: Record<FatigueStatus, string> = {
  CRITICAL: 'border-red-200 bg-red-50/50',
  WARNING: 'border-amber-200 bg-amber-50/50',
  HEALTHY: 'border-surface-200 bg-white',
};

const autoRefreshLog = [
  { time: '3:42 PM', action: 'Auto-refreshed Variant #8 after CTR dropped below 1.5%' },
  { time: '1:15 PM', action: 'Scheduled refresh for Variant #3 - new copy variants queued' },
  { time: '11:30 AM', action: 'Variant #11 creative replaced. New CTR: 2.8% (was 1.2%)' },
  { time: '9:00 AM', action: 'Daily fatigue scan completed. 2 variants flagged.' },
];

export default function FatiguePage() {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-surface-900">Fatigue Monitor</h2>
        <p className="mt-1 text-sm text-surface-800/60">
          Variants sorted by fatigue urgency. Refresh creatives before performance drops.
        </p>
      </div>

      {/* Grid */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {variants.map((v) => {
          const chartData = v.ctrTrend.map((val, i) => ({ v: val, i }));
          return (
            <div key={v.id} className={cn('rounded-xl border p-4 transition-shadow hover:shadow-md', statusBorder[v.status])}>
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm font-medium text-surface-900 line-clamp-2">{v.copy}</p>
                <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold', statusStyles[v.status])}>
                  {v.status}
                </span>
              </div>

              <div className="mt-3 flex items-center gap-4 text-xs text-surface-800/60">
                <span>Freq: <strong className="text-surface-800">{v.frequency}x</strong></span>
                <span>CTR: <strong className="text-surface-800">{v.ctrTrend[v.ctrTrend.length - 1]}%</strong></span>
              </div>

              <div className="mt-3 flex items-end justify-between">
                <div>
                  <p className={cn('text-sm font-semibold', v.status === 'CRITICAL' ? 'text-red-600' : v.status === 'WARNING' ? 'text-amber-600' : 'text-green-600')}>
                    {v.daysLeft} days left
                  </p>
                  <p className="text-xs text-surface-800/40">Est. fatigue: {v.estFatigueDate}</p>
                </div>
                <div className="h-10 w-24">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={chartData}>
                      <Line
                        type="monotone"
                        dataKey="v"
                        stroke={v.status === 'CRITICAL' ? '#ef4444' : v.status === 'WARNING' ? '#f59e0b' : '#22c55e'}
                        strokeWidth={1.5}
                        dot={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <button className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-surface-200 bg-white px-3 py-1.5 text-xs font-medium text-surface-800 transition-colors hover:bg-surface-50">
                <RefreshCw className="h-3 w-3" />
                Refresh Creative
              </button>
            </div>
          );
        })}
      </div>

      {/* Auto-refresh Log */}
      <div className="card">
        <h3 className="mb-4 text-sm font-semibold text-surface-900">Auto-Refresh Log</h3>
        <div className="space-y-3">
          {autoRefreshLog.map((entry, i) => (
            <div key={i} className="flex gap-3 text-sm">
              <span className="shrink-0 text-xs text-surface-800/40">{entry.time}</span>
              <span className="text-surface-800/70">{entry.action}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
