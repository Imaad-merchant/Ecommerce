'use client';

import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
} from 'recharts';

const DEMO_DATA = Array.from({ length: 30 }, (_, i) => {
  const date = new Date();
  date.setDate(date.getDate() - (29 - i));
  return {
    date: date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
    roas: 1.5 + Math.random() * 3 + (i / 30) * 0.5, // trending up
    target: 2.5,
  };
});

export function RoasChart({ data = DEMO_DATA }: { data?: typeof DEMO_DATA }) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h3 className="text-lg font-semibold text-gray-900">ROAS Trend</h3>
          <p className="text-sm text-gray-500">Return on ad spend over time</p>
        </div>
      </div>
      <ResponsiveContainer width="100%" height={280}>
        <LineChart data={data}>
          <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
          <XAxis dataKey="date" tick={{ fontSize: 12 }} tickLine={false} />
          <YAxis tick={{ fontSize: 12 }} tickLine={false} tickFormatter={(v) => `${v}x`} />
          <Tooltip
            contentStyle={{
              borderRadius: '12px',
              border: '1px solid #e5e7eb',
            }}
            formatter={(value: number) => [`${value.toFixed(2)}x`, 'ROAS']}
          />
          <ReferenceLine y={2.5} stroke="#f59e0b" strokeDasharray="5 5" label="Target" />
          <ReferenceLine y={1} stroke="#ef4444" strokeDasharray="5 5" label="Breakeven" />
          <Line
            type="monotone"
            dataKey="roas"
            stroke="#8b5cf6"
            strokeWidth={2.5}
            dot={false}
            activeDot={{ r: 5 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
