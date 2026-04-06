'use client';

import { AlertTriangle, RefreshCw } from 'lucide-react';
import { LineChart, Line, ResponsiveContainer } from 'recharts';

interface FatigueItem {
  id: string;
  variantName: string;
  estFatigueDays: number;
  currentCtr: number;
  ctrTrend: number[];
  frequency: number;
}

const demoFatigueItems: FatigueItem[] = [
  {
    id: '1',
    variantName: 'Variant #3 - "Transform Your Morning"',
    estFatigueDays: 2,
    currentCtr: 2.46,
    ctrTrend: [3.2, 3.1, 2.9, 2.8, 2.6, 2.5, 2.46],
    frequency: 4.1,
  },
  {
    id: '2',
    variantName: 'Variant #9 - "Limited Time Offer"',
    estFatigueDays: 4,
    currentCtr: 1.89,
    ctrTrend: [2.5, 2.4, 2.3, 2.1, 2.0, 1.95, 1.89],
    frequency: 3.8,
  },
  {
    id: '3',
    variantName: 'Variant #14 - "Customer Favorite"',
    estFatigueDays: 6,
    currentCtr: 2.12,
    ctrTrend: [2.6, 2.5, 2.5, 2.4, 2.3, 2.2, 2.12],
    frequency: 3.2,
  },
];

export default function FatigueAlerts() {
  return (
    <div className="space-y-3">
      {demoFatigueItems.map((item) => {
        const chartData = item.ctrTrend.map((v, i) => ({ v, i }));
        const urgent = item.estFatigueDays <= 3;

        return (
          <div
            key={item.id}
            className={`rounded-lg border p-3 ${
              urgent
                ? 'border-amber-200 bg-amber-50'
                : 'border-surface-200 bg-white'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <AlertTriangle
                    className={`h-4 w-4 shrink-0 ${
                      urgent ? 'text-amber-500' : 'text-surface-800/40'
                    }`}
                  />
                  <p className="truncate text-sm font-medium text-surface-900">
                    {item.variantName}
                  </p>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
                  <span
                    className={`font-semibold ${
                      urgent ? 'text-amber-600' : 'text-surface-800/60'
                    }`}
                  >
                    Est. fatigue in {item.estFatigueDays} days
                  </span>
                  <span className="text-surface-800/40">
                    CTR {item.currentCtr}%
                  </span>
                  <span className="text-surface-800/40">
                    Freq {item.frequency}x
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <div className="h-8 w-16">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={chartData}>
                      <Line
                        type="monotone"
                        dataKey="v"
                        stroke={urgent ? '#f59e0b' : '#94a3b8'}
                        strokeWidth={1.5}
                        dot={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
                <button className="inline-flex items-center gap-1 rounded-lg border border-surface-200 bg-white px-2.5 py-1.5 text-xs font-medium text-surface-800 transition-colors hover:bg-surface-50">
                  <RefreshCw className="h-3 w-3" />
                  Refresh
                </button>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
