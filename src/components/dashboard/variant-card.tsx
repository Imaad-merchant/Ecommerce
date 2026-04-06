'use client';

import { cn } from '@/lib/utils';
import { LineChart, Line, ResponsiveContainer } from 'recharts';

type VariantStatus = 'ACTIVE' | 'WINNER' | 'FATIGUED' | 'KILLED';

interface VariantCardProps {
  headline: string;
  primaryText: string;
  angle: string;
  angleColor: string;
  score: number;
  demographic: string;
  roas: number;
  ctr: number;
  spend: number;
  budgetShare: number;
  impressions: number;
  clicks: number;
  sparklineData: number[];
  status: VariantStatus;
}

const statusStyles: Record<VariantStatus, string> = {
  ACTIVE: 'bg-blue-100 text-blue-700',
  WINNER: 'bg-green-100 text-green-700',
  FATIGUED: 'bg-amber-100 text-amber-700',
  KILLED: 'bg-red-100 text-red-700',
};

export default function VariantCard({
  headline,
  primaryText,
  angle,
  angleColor,
  score,
  demographic,
  roas,
  ctr,
  spend,
  budgetShare,
  impressions,
  clicks,
  sparklineData,
  status,
}: VariantCardProps) {
  const chartData = sparklineData.map((v, i) => ({ v, i }));

  return (
    <div className="card space-y-3 transition-shadow hover:shadow-md">
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium"
            style={{ backgroundColor: angleColor + '20', color: angleColor }}
          >
            {angle}
          </span>
          <span className={cn('rounded-full px-2 py-0.5 text-xs font-medium', statusStyles[status])}>
            {status}
          </span>
        </div>
        <div className="flex items-center gap-1 rounded-full bg-brand-100 px-2 py-0.5">
          <span className="text-xs font-semibold text-brand-700">{score}</span>
          <span className="text-xs text-brand-600">/100</span>
        </div>
      </div>

      {/* Copy Preview */}
      <div>
        <p className="font-semibold text-surface-900 text-sm leading-tight">{headline}</p>
        <p className="mt-1 text-xs text-surface-800/60 line-clamp-2">{primaryText}</p>
      </div>

      {/* Demographic */}
      <p className="text-xs text-surface-800/50">{demographic}</p>

      {/* Metrics Grid */}
      <div className="grid grid-cols-2 gap-x-4 gap-y-2">
        <div>
          <p className="text-xs text-surface-800/50">ROAS</p>
          <p className="text-sm font-semibold text-surface-900">{roas.toFixed(2)}x</p>
        </div>
        <div>
          <p className="text-xs text-surface-800/50">CTR</p>
          <p className="text-sm font-semibold text-surface-900">{ctr.toFixed(2)}%</p>
        </div>
        <div>
          <p className="text-xs text-surface-800/50">Spend</p>
          <p className="text-sm font-semibold text-surface-900">${spend.toLocaleString()}</p>
        </div>
        <div>
          <p className="text-xs text-surface-800/50">Impressions</p>
          <p className="text-sm font-semibold text-surface-900">{(impressions / 1000).toFixed(1)}K</p>
        </div>
      </div>

      {/* Budget Bar */}
      <div>
        <div className="flex items-center justify-between text-xs">
          <span className="text-surface-800/50">Budget Share</span>
          <span className="font-medium text-surface-800">{budgetShare}%</span>
        </div>
        <div className="mt-1 h-1.5 rounded-full bg-surface-100">
          <div
            className="h-1.5 rounded-full bg-brand-500 transition-all"
            style={{ width: `${Math.min(budgetShare, 100)}%` }}
          />
        </div>
      </div>

      {/* 7-day CTR Sparkline */}
      <div className="flex items-center justify-between">
        <span className="text-xs text-surface-800/50">7d CTR trend</span>
        <div className="h-8 w-20">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData}>
              <Line
                type="monotone"
                dataKey="v"
                stroke={status === 'FATIGUED' ? '#f59e0b' : '#6366f1'}
                strokeWidth={1.5}
                dot={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
