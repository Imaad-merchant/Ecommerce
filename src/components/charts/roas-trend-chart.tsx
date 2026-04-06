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

const generateData = () => {
  const data = [];
  const now = new Date();
  for (let i = 29; i >= 0; i--) {
    const date = new Date(now);
    date.setDate(date.getDate() - i);
    data.push({
      date: date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      roas: +(2.0 + Math.random() * 3.0).toFixed(2),
    });
  }
  return data;
};

const data = generateData();

export default function RoasTrendChart() {
  return (
    <div className="card">
      <h3 className="mb-4 text-sm font-semibold text-surface-900">ROAS Trend (30 days)</h3>
      <div className="h-72">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis
              dataKey="date"
              tick={{ fontSize: 11, fill: '#94a3b8' }}
              tickLine={false}
              axisLine={false}
            />
            <YAxis
              tick={{ fontSize: 11, fill: '#94a3b8' }}
              tickLine={false}
              axisLine={false}
              tickFormatter={(v) => `${v}x`}
              domain={[0, 6]}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: '#fff',
                border: '1px solid #e2e8f0',
                borderRadius: '8px',
                fontSize: '12px',
              }}
              formatter={(value: number) => [`${value}x`, 'ROAS']}
            />
            <ReferenceLine
              y={1}
              stroke="#ef4444"
              strokeDasharray="6 3"
              label={{ value: 'Breakeven', position: 'right', fontSize: 10, fill: '#ef4444' }}
            />
            <ReferenceLine
              y={3.5}
              stroke="#22c55e"
              strokeDasharray="6 3"
              label={{ value: 'Target 3.5x', position: 'right', fontSize: 10, fill: '#22c55e' }}
            />
            <Line
              type="monotone"
              dataKey="roas"
              stroke="#6366f1"
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 4, fill: '#6366f1' }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
