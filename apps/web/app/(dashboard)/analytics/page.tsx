import { KpiCard } from '@/components/dashboard/kpi-card';
import { SpendRevenueChart } from '@/components/charts/spend-revenue-chart';
import { RoasChart } from '@/components/charts/roas-chart';
import { DollarSign, TrendingUp, Target, Users, ShoppingCart, MousePointer } from 'lucide-react';

const TOP_ADS = [
  { headline: 'Your Style, Elevated', product: 'Wireless Earbuds', roas: 4.8, spend: 342, revenue: 1641, conversions: 32 },
  { headline: 'Hear Every Detail', product: 'Wireless Earbuds', roas: 4.2, spend: 287, revenue: 1205, conversions: 28 },
  { headline: 'Built to Last', product: 'Water Bottle', roas: 5.1, spend: 156, revenue: 795, conversions: 22 },
  { headline: 'Classic Never Fades', product: 'Leather Wallet', roas: 3.8, spend: 198, revenue: 752, conversions: 15 },
  { headline: '50% Off This Week', product: 'Wireless Earbuds', roas: 3.1, spend: 412, revenue: 1277, conversions: 35 },
];

export default function AnalyticsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Analytics</h1>
        <p className="text-gray-500 mt-1">Deep performance insights across all campaigns</p>
      </div>

      {/* Aggregate KPIs */}
      <div className="grid grid-cols-3 lg:grid-cols-6 gap-4">
        <KpiCard title="Total Spend (30d)" value="$12,487" icon={DollarSign} iconColor="text-blue-600 bg-blue-50" />
        <KpiCard title="Total Revenue (30d)" value="$47,241" icon={TrendingUp} iconColor="text-green-600 bg-green-50" />
        <KpiCard title="Avg ROAS" value="3.78x" icon={Target} iconColor="text-purple-600 bg-purple-50" />
        <KpiCard title="Conversions" value="487" icon={ShoppingCart} iconColor="text-orange-600 bg-orange-50" />
        <KpiCard title="Avg CPA" value="$25.64" icon={Users} iconColor="text-red-600 bg-red-50" />
        <KpiCard title="Avg CTR" value="3.2%" icon={MousePointer} iconColor="text-cyan-600 bg-cyan-50" />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <SpendRevenueChart />
        <RoasChart />
      </div>

      {/* Top Performing Ads */}
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">Top Performing Ads (30d)</h3>
        <table className="w-full">
          <thead>
            <tr className="border-b border-gray-100">
              <th className="text-left text-xs font-medium text-gray-500 uppercase pb-3">Ad</th>
              <th className="text-right text-xs font-medium text-gray-500 uppercase pb-3">ROAS</th>
              <th className="text-right text-xs font-medium text-gray-500 uppercase pb-3">Spend</th>
              <th className="text-right text-xs font-medium text-gray-500 uppercase pb-3">Revenue</th>
              <th className="text-right text-xs font-medium text-gray-500 uppercase pb-3">Conv.</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {TOP_ADS.map((ad, i) => (
              <tr key={i} className="hover:bg-gray-50/50">
                <td className="py-3">
                  <p className="font-medium text-gray-900">{ad.headline}</p>
                  <p className="text-xs text-gray-400">{ad.product}</p>
                </td>
                <td className="py-3 text-right">
                  <span className="font-bold text-green-600">{ad.roas.toFixed(1)}x</span>
                </td>
                <td className="py-3 text-right text-gray-600">${ad.spend}</td>
                <td className="py-3 text-right font-medium text-gray-900">${ad.revenue.toLocaleString()}</td>
                <td className="py-3 text-right text-gray-600">{ad.conversions}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
